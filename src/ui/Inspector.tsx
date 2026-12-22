import { Copy, FlipHorizontal2, RotateCcw, RotateCw, Trash2, TriangleAlert } from 'lucide-react'
import { useMemo } from 'react'
import { entryOf, FINISHES } from '../catalogue/catalogue.ts'
import { FLOORS, isOutdoor, PAINTS } from '../catalogue/surfaces.ts'
import { formatArea, formatLength, formatSize } from '../geometry/units.ts'
import { distance } from '../geometry/vec.ts'
import { endsOf } from '../plan/graphEdits.ts'
import { isItemId, isNodeId, isOpeningId, isRoomId, isWallId } from '../plan/ids.ts'
import { LIMITS, type Item, type Opening, type Plan, type PlanNode, type Room, type Wall } from '../plan/schema.ts'
import { findConflicts, type Conflict } from '../plan/solids.ts'
import { roomRegions, structureOf } from '../plan/structure.ts'
import { duplicateSelection, flipSelection, removeSelection, rotateSelection } from '../store/actions.ts'
import { useEditor, usePlan } from '../store/editor.ts'
import { Button, Field, IconButton, LengthField, Segmented, Swatches } from './controls.tsx'

/** Properties of the selection, or a summary of the home when nothing is selected. */
export function Inspector() {
  const plan = usePlan()
  const selection = useEditor((state) => state.selection)
  if (selection && isWallId(selection)) {
    const wall = plan.walls[selection]
    if (wall) return <WallPanel wall={wall} plan={plan} />
  }
  if (selection && isNodeId(selection)) {
    const node = plan.nodes[selection]
    if (node) return <CornerPanel node={node} plan={plan} />
  }
  if (selection && isOpeningId(selection)) {
    const opening = plan.openings[selection]
    if (opening) return <OpeningPanel opening={opening} plan={plan} />
  }
  if (selection && isRoomId(selection)) {
    const room = plan.rooms[selection]
    if (room) return <RoomPanel key={room.id} room={room} plan={plan} />
  }
  if (selection && isItemId(selection)) {
    const item = plan.items[selection]
    if (item) return <ItemPanel item={item} plan={plan} />
  }
  return <Overview plan={plan} />
}

function Panel({ title, actions, children }: { title: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex min-h-8 items-center justify-between">
        <h2 className="text-base font-semibold">{title}</h2>
        <div className="-mr-1.5 flex">{actions}</div>
      </div>
      {children}
    </div>
  )
}

const DeleteButton = ({ label }: { label: string }) => (
  <IconButton label={`Delete ${label}`} shortcut="Delete" onClick={removeSelection}>
    <Trash2 />
  </IconButton>
)

function WallPanel({ wall, plan }: { wall: Wall; plan: Plan }) {
  const run = useEditor((state) => state.run)
  const [a, b] = endsOf(plan, wall)
  const wallIds = Object.values(plan.walls).map((w) => w.id)
  const isShared = Object.values(plan.walls).some((w) => w.thickness !== wall.thickness || w.height !== wall.height)
  return (
    <Panel title="Wall" actions={<DeleteButton label="wall" />}>
      <LengthField label="Length" value={distance(a, b)} range={[100, 100_000]} onChange={(length) => run({ type: 'resizeWall', id: wall.id, length, fixed: wall.a })} />
      <LengthField label="Thickness" value={wall.thickness} range={LIMITS.thickness} onChange={(thickness) => run({ type: 'updateWalls', ids: [wall.id], change: { thickness } })} />
      <LengthField label="Height" value={wall.height} range={LIMITS.wallHeight} onChange={(height) => run({ type: 'updateWalls', ids: [wall.id], change: { height } })} />
      <p className="text-soft">Length is measured along the centre line. Walls square to this one move with it.</p>
      {isShared && (
        <Button onClick={() => run({ type: 'updateWalls', ids: wallIds, change: { height: wall.height } })}>Use this height for all walls</Button>
      )}
    </Panel>
  )
}

function CornerPanel({ node, plan }: { node: PlanNode; plan: Plan }) {
  const units = useEditor((state) => state.units)
  const walls = Object.values(plan.walls).filter((wall) => wall.a === node.id || wall.b === node.id)
  return (
    <Panel title="Corner">
      <p className="text-soft">Drag it, or use the arrow keys. The {walls.length === 1 ? 'wall follows' : `${walls.length} walls that meet here follow`}.</p>
      <Field label="From the left">
        <span className="figures">{formatLength(node.x, units)}</span>
      </Field>
      <Field label="From the top">
        <span className="figures">{formatLength(node.y, units)}</span>
      </Field>
    </Panel>
  )
}

function OpeningPanel({ opening, plan }: { opening: Opening; plan: Plan }) {
  const run = useEditor((state) => state.run)
  const length = structureOf(plan).footprints.get(opening.wallId)?.length ?? 0
  const change = (value: Extract<Parameters<typeof run>[0], { type: 'updateOpening' }>['change']) => run({ type: 'updateOpening', id: opening.id, change: value })
  const isHinged = opening.kind === 'door' && (opening.style === 'hinged' || opening.style === 'double')
  return (
    <Panel
      title={opening.kind === 'door' ? 'Door' : 'Window'}
      actions={
        <>
          {isHinged && (
            <IconButton label="Flip opening direction" shortcut="X" onClick={flipSelection}>
              <FlipHorizontal2 />
            </IconButton>
          )}
          <DeleteButton label={opening.kind} />
        </>
      }
    >
      {opening.kind === 'door' && (
        <Field label="Type">
          <select className="h-8 w-full rounded-md border border-line bg-surface px-2 hover:border-line-strong" aria-label="Door type" value={opening.style} onChange={(event) => change({ style: parseStyle(event.target.value) })}>
            <option value="hinged">Single</option>
            <option value="double">Double</option>
            <option value="sliding">Sliding glass</option>
            <option value="open">Open doorway</option>
          </select>
        </Field>
      )}
      <LengthField label="Width" value={opening.width} range={LIMITS.openingWidth} onChange={(width) => change({ width })} />
      <LengthField label="Height" value={opening.height} range={LIMITS.openingHeight} onChange={(height) => change({ height })} />
      {opening.kind === 'window' && <LengthField label="Sill height" value={opening.sill} range={LIMITS.sill} onChange={(sill) => change({ sill })} />}
      <LengthField
        label="From wall start"
        value={opening.offset - opening.width / 2}
        range={[0, length]}
        onChange={(start) => run({ type: 'moveOpening', id: opening.id, wallId: opening.wallId, offset: start + opening.width / 2 })}
      />
    </Panel>
  )
}

const parseStyle = (value: string) => (value === 'double' || value === 'sliding' || value === 'open' ? value : 'hinged')

function RoomPanel({ room, plan }: { room: Room; plan: Plan }) {
  const run = useEditor((state) => state.run)
  const units = useEditor((state) => state.units)
  const region = roomRegions(plan).find((entry) => entry.room.id === room.id)?.region
  return (
    <Panel title="Room">
      <div>
        <label className="mb-1 block text-soft" htmlFor="room-name">
          Name
        </label>
        <input
          id="room-name"
          className="h-8 w-full rounded-md border border-line bg-surface px-2 hover:border-line-strong"
          defaultValue={room.name}
          maxLength={60}
          onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
          onBlur={(event) => {
            const name = event.target.value.trim()
            if (name === '') event.target.value = room.name
            else if (name !== room.name) run({ type: 'updateRoom', id: room.id, change: { name } })
          }}
        />
      </div>
      {region && (
        <Field label="Floor area">
          <span className="figures text-base font-semibold" data-testid="room-area">
            {formatArea(region.area, units)}
          </span>
        </Field>
      )}
      <Swatches label="Floor" choices={FLOORS} value={room.floor} onChange={(floor) => run({ type: 'updateRoom', id: room.id, change: { floor } })} />
      <Swatches label="Walls" choices={PAINTS} value={room.paint} onChange={(paint) => run({ type: 'updateRoom', id: room.id, change: { paint } })} />
    </Panel>
  )
}

function ItemPanel({ item, plan }: { item: Item; plan: Plan }) {
  const run = useEditor((state) => state.run)
  const units = useEditor((state) => state.units)
  const entry = entryOf(item.type)
  const conflicts = useMemo(() => findConflicts(plan).filter((conflict) => conflict.items.some((id) => id === item.id)), [plan, item.id])
  const change = (value: Partial<Omit<Item, 'id' | 'type'>>) => run({ type: 'updateItem', id: item.id, change: value })
  return (
    <Panel
      title={entry.label}
      actions={
        <>
          <IconButton label="Duplicate" shortcut="⌘D" onClick={duplicateSelection}>
            <Copy />
          </IconButton>
          <DeleteButton label={entry.label.toLowerCase()} />
        </>
      }
    >
      {conflicts.length > 0 && <ConflictNote conflicts={conflicts} plan={plan} self={item} />}
      {entry.resize ? (
        <>
          <LengthField label="Width" value={item.width} range={entry.resize.width} onChange={(width) => change({ width })} />
          <LengthField label="Depth" value={item.depth} range={entry.resize.depth} onChange={(depth) => change({ depth })} />
        </>
      ) : (
        <Field label="Size">
          <span className="figures">
            {formatSize(item.width, units)} × {formatSize(item.depth, units)}
          </span>
        </Field>
      )}
      <Field label={`Rotation ${Math.round(item.rotation)}°`}>
        <div className="flex gap-1">
          <IconButton label="Rotate 45° left" shortcut="Shift R" onClick={() => rotateSelection(-45)}>
            <RotateCcw />
          </IconButton>
          <IconButton label="Rotate 45° right" shortcut="R" onClick={() => rotateSelection(45)}>
            <RotateCw />
          </IconButton>
        </div>
      </Field>
      <Swatches label="Finish" choices={FINISHES} value={item.finish} onChange={(finish) => change({ finish })} />
    </Panel>
  )
}

function describeConflict(conflict: Conflict, plan: Plan, self: Item['id'] | null): string {
  const nameOf = (id: Item['id']) => entryOf(plan.items[id]?.type ?? 'sofa').label
  const [first] = conflict.items
  switch (conflict.kind) {
    case 'wall':
      return self ? 'Stands inside a wall' : `${nameOf(first)} stands inside a wall`
    case 'door':
      return self ? 'Blocks a door from opening' : `${nameOf(first)} blocks a door from opening`
    case 'item': {
      const [, second] = conflict.items
      if (self) return `Overlaps the ${nameOf(first === self ? second : first).toLowerCase()}`
      return `${nameOf(first)} overlaps ${nameOf(second).toLowerCase()}`
    }
  }
}

function ConflictNote({ conflicts, plan, self }: { conflicts: Conflict[]; plan: Plan; self: Item }) {
  return (
    <ul className="rounded-lg bg-warn-wash px-3 py-2 text-warn" data-testid="conflict">
      {conflicts.map((conflict, i) => (
        <li key={i} className="flex items-center gap-2 py-0.5">
          <TriangleAlert className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />
          {describeConflict(conflict, plan, self.id)}
        </li>
      ))}
    </ul>
  )
}

function Overview({ plan }: { plan: Plan }) {
  const units = useEditor((state) => state.units)
  const select = useEditor((state) => state.select)
  const setUnits = useEditor((state) => state.setUnits)
  const conflicts = useMemo(() => findConflicts(plan), [plan])
  const regions = roomRegions(plan)
  const inside = regions.filter(({ room }) => !isOutdoor(room.floor)).reduce((sum, { region }) => sum + region.area, 0)
  const outside = regions.filter(({ room }) => isOutdoor(room.floor)).reduce((sum, { region }) => sum + region.area, 0)
  return (
    <div className="flex flex-col gap-5 p-4">
      <div>
        <div className="flex items-start justify-between">
          <h2 className="text-soft">Internal floor area</h2>
          <div className="w-28">
            <Segmented label="Units" choices={[{ value: 'metric', label: 'm' }, { value: 'imperial', label: 'ft' }]} value={units} onChange={setUnits} />
          </div>
        </div>
        <p className="figures text-3xl font-semibold tracking-tight" data-testid="total-area">
          {formatArea(inside, units)}
        </p>
        {outside > 0 && <p className="figures mt-0.5 text-soft">{formatArea(outside, units)} outdoors</p>}
      </div>

      {conflicts.length > 0 && (
        <section aria-labelledby="issues">
          <h3 id="issues" className="mb-1.5 font-semibold text-warn">
            {conflicts.length === 1 ? '1 thing in the way' : `${conflicts.length} things in the way`}
          </h3>
          <ul className="flex flex-col gap-1">
            {conflicts.slice(0, 8).map((conflict, i) => (
              <li key={i}>
                <button type="button" className="flex w-full items-center gap-2 rounded-md bg-warn-wash px-2.5 py-1.5 text-left text-warn hover:underline" onClick={() => select(conflict.items[0])}>
                  <TriangleAlert className="size-4 shrink-0 stroke-[1.75]" aria-hidden="true" />
                  {describeConflict(conflict, plan, null)}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="rooms">
        <h3 id="rooms" className="mb-1 font-semibold">
          Rooms
        </h3>
        {regions.length === 0 ? (
          <p className="text-soft">Close a loop of walls and the room appears here with its area.</p>
        ) : (
          <ul className="-mx-2">
            {regions.map(({ room, region }) => (
              <li key={room.id}>
                <button type="button" className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-hover max-md:py-2.5" onClick={() => select(room.id)}>
                  <span className="size-4 shrink-0 rounded-[4px] border border-black/10" style={{ background: FLOORS[room.floor].hex }} />
                  <span className="min-w-0 flex-1 truncate">{room.name}</span>
                  <span className="figures text-soft">{formatArea(region.area, units)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
