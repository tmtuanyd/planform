import { entryOf } from '../catalogue/catalogue.ts'
import { snapPoint, type SnapContext, type SnapResult } from '../geometry/snap.ts'
import { flushToWalls, placeAgainstWall, type Placement } from '../geometry/placement.ts'
import { add, direction, distance, projectOnLine, roundMm, scale, sub, type Point } from '../geometry/vec.ts'
import { gridStep, nudgeStep, parseLength } from '../geometry/units.ts'
import { endsOf } from '../plan/graphEdits.ts'
import { isItemId, isNodeId, isOpeningId, isRoomId, isWallId, type EntityId } from '../plan/ids.ts'
import type { Command, OpeningSpec } from '../plan/commands.ts'
import type { Item, NodeId, Plan, WallId } from '../plan/schema.ts'
import { itemOutline } from '../plan/solids.ts'
import { structureOf } from '../plan/structure.ts'
import { clearDraft, useDraft } from './draft.ts'
import { useEditor } from './editor.ts'

/**
 * What a pointer or key press means, shared by the 2D canvas, the 3D view and the keyboard.
 * These functions translate gestures into commands; the views only report positions.
 */

const committed = (): Plan => useEditor.getState().history.plan

/** Snapping targets, leaving out the corners being moved and the walls attached to them. */
export function snapContext(plan: Plan, options: { anchor: Point | null; tolerance: number; moving: readonly NodeId[] }): SnapContext {
  const moving = new Set(options.moving)
  return {
    corners: Object.values(plan.nodes).filter((node) => !moving.has(node.id)),
    walls: Object.values(plan.walls)
      .filter((wall) => !moving.has(wall.a) && !moving.has(wall.b))
      .map((wall) => endsOf(plan, wall)),
    anchor: options.anchor,
    tolerance: options.tolerance,
    grid: gridStep(useEditor.getState().units),
  }
}

/** The nearest wall to a point, measured to its centre line. */
export function wallNear(plan: Plan, at: Point, reach: number): { wallId: WallId; along: number; side: 'left' | 'right' } | null {
  let best: { wallId: WallId; along: number; side: 'left' | 'right'; away: number } | null = null
  for (const [wallId, wall] of structureOf(plan).footprints) {
    const projection = projectOnLine(at, wall.a, wall.b)
    if (!projection || projection.along < 0 || projection.along > wall.length || projection.away > reach) continue
    if (best && projection.away >= best.away) continue
    const isRight = wall.dir.x * (at.y - wall.a.y) - wall.dir.y * (at.x - wall.a.x) > 0
    best = { wallId, along: projection.along, side: isRight ? 'right' : 'left', away: projection.away }
  }
  return best
}

export function openingCommandAt(spec: OpeningSpec, at: Point, reach: number): Command | null {
  const hit = wallNear(committed(), at, reach)
  if (!hit) return null
  const offset = Math.round(hit.along / 50) * 50
  return { type: 'addOpening', wallId: hit.wallId, offset, spec: spec.kind === 'door' ? { ...spec, swing: hit.side } : spec }
}

/** The command that drags an entity so that the point first grabbed at `from` arrives at `to`. */
export function dragCommand(id: EntityId, from: Point, to: Point, tolerance: number): Command | null {
  const plan = committed()
  const delta = sub(to, from)
  if (isNodeId(id)) {
    const node = plan.nodes[id]
    if (!node) return null
    const { point } = snapPoint(add(node, delta), snapContext(plan, { anchor: null, tolerance, moving: [id] }))
    return { type: 'moveCorners', moves: [{ id, ...point }] }
  }
  if (isWallId(id)) {
    const wall = plan.walls[id]
    if (!wall) return null
    const [start] = endsOf(plan, wall)
    const { point } = snapPoint(add(start, delta), snapContext(plan, { anchor: null, tolerance, moving: [wall.a, wall.b] }))
    return { type: 'dragWall', id, delta: sub(point, start) }
  }
  if (isOpeningId(id)) {
    const opening = plan.openings[id]
    const hit = wallNear(plan, to, 600)
    if (!opening || !hit) return null
    return { type: 'moveOpening', id, wallId: hit.wallId, offset: Math.round(hit.along / 50) * 50 }
  }
  if (isItemId(id)) {
    const item = plan.items[id]
    return item ? { type: 'updateItem', id, change: settleItem(plan, { ...item, ...add(item, delta) }) } : null
  }
  return null
}

function settleItem(plan: Plan, item: Item): Point {
  const step = nudgeStep(useEditor.getState().units)
  const rounded = { ...item, x: Math.round(item.x / step) * step, y: Math.round(item.y / step) * step }
  return add(rounded, flushToWalls(itemOutline(rounded), structureOf(plan).footprints.values(), 100))
}

/** Degrees that turn an item's front towards a point, in 15° steps unless `isFree`. */
export function rotationTowards(centre: Point, to: Point, isFree: boolean): number {
  const degrees = (Math.atan2(centre.x - to.x, to.y - centre.y) * 180) / Math.PI
  const step = isFree ? 1 : 15
  return (Math.round(degrees / step) * step + 360) % 360
}

/** Where a new piece would land: against a wall when close to one, else free on the floor. */
export function ghostAt(at: Point): Placement | null {
  const { tool, ghost } = useEditor.getState()
  if (tool.kind !== 'item') return null
  const { depth, stacking } = entryOf(tool.type)
  const isFree = stacking === 'flat' || stacking === 'seat' || tool.type === 'pendant'
  const plan = committed()
  const against = isFree ? null : placeAgainstWall(at, depth, structureOf(plan).footprints.values(), 250)
  return against ?? { x: roundMm(at.x), y: roundMm(at.y), rotation: ghost?.rotation ?? 0 }
}

export function placeGhost(): void {
  const { tool, ghost, run, setTool, select, history } = useEditor.getState()
  if (tool.kind !== 'item' || !ghost) return
  const { width, depth, finish } = entryOf(tool.type)
  const id = `i${history.plan.nextId}` as const
  run({ type: 'addItem', item: { type: tool.type, ...ghost, width, depth, finish } })
  setTool({ kind: 'select' })
  select(id)
}

/** Places the next corner of the wall being drawn. Reaching an existing wall ends the chain. */
export function placeWallCorner(target: SnapResult): void {
  const { anchor } = useDraft.getState()
  if (!anchor) {
    useDraft.setState({ anchor: target.point, typed: null })
    return
  }
  if (distance(anchor, target.point) < 50) return
  const { run, wallShape } = useEditor.getState()
  run({ type: 'addWalls', segments: [[anchor, target.point]], ...wallShape })
  if (target.kind === 'corner' || target.kind === 'wall') clearDraft()
  else useDraft.setState({ anchor: target.point, typed: null })
}

/** Finishes the current segment at a typed length, in the direction the pointer shows. */
export function placeWallByLength(text: string): boolean {
  const { anchor, cursor } = useDraft.getState()
  const length = parseLength(text, useEditor.getState().units)
  const dir = anchor && cursor ? direction(anchor, cursor.point) : null
  if (!anchor || !dir || length === null || length < 50) return false
  const point = add(anchor, scale(dir, length))
  placeWallCorner({ point, kind: 'free', guides: [] })
  // The pointer has not moved, so keep the same direction for the next segment.
  useDraft.setState({ cursor: { point: add(point, scale(dir, 1000)), kind: 'free', guides: [] } })
  return true
}

export function placeRoom(from: Point, to: Point): void {
  if (Math.abs(to.x - from.x) < 500 || Math.abs(to.y - from.y) < 500) return
  const { run, wallShape } = useEditor.getState()
  const corners = [from, { x: to.x, y: from.y }, to, { x: from.x, y: to.y }]
  const segments = corners.map((corner, i): [Point, Point] => [corner, corners[(i + 1) % 4] ?? from])
  run({ type: 'addWalls', segments, ...wallShape })
}

export function removeSelection(): void {
  const { selection, run } = useEditor.getState()
  if (selection && (isWallId(selection) || isOpeningId(selection) || isItemId(selection))) run({ type: 'remove', id: selection })
}

export function duplicateSelection(): void {
  const { selection, history, run, select } = useEditor.getState()
  const item = selection && isItemId(selection) ? history.plan.items[selection] : undefined
  if (!item) return
  const { id: _, ...copy } = item
  const id = `i${history.plan.nextId}` as const
  run({ type: 'addItem', item: { ...copy, x: item.x + 200, y: item.y + 200 } })
  select(id)
}

export function rotateSelection(degrees: number): void {
  const { selection, history, run, tool, ghost, setGhost } = useEditor.getState()
  if (tool.kind === 'item' && ghost) {
    setGhost({ ...ghost, rotation: (ghost.rotation + degrees + 360) % 360 })
    return
  }
  const item = selection && isItemId(selection) ? history.plan.items[selection] : undefined
  if (item) run({ type: 'updateItem', id: item.id, change: { rotation: item.rotation + degrees } }, `rotate ${item.id}`)
}

export function flipSelection(): void {
  const { selection, history, run } = useEditor.getState()
  const door = selection && isOpeningId(selection) ? history.plan.openings[selection] : undefined
  if (door?.kind !== 'door') return
  // Cycles through the four ways a door can hang.
  const hinge = door.swing === 'left' ? (door.hinge === 'start' ? 'end' : 'start') : door.hinge
  run({ type: 'updateOpening', id: door.id, change: { hinge, swing: door.swing === 'left' ? 'right' : 'left' } })
}

export function nudgeSelection(dx: number, dy: number): void {
  const { selection, history, run, units } = useEditor.getState()
  if (!selection || isRoomId(selection)) return
  const { plan } = history
  const delta = scale({ x: dx, y: dy }, nudgeStep(units))
  const key = `nudge ${selection}`
  if (isItemId(selection)) {
    const item = plan.items[selection]
    if (item) run({ type: 'updateItem', id: selection, change: add(item, delta) }, key)
  } else if (isNodeId(selection)) {
    const node = plan.nodes[selection]
    if (node) run({ type: 'moveCorners', moves: [{ id: selection, ...add(node, delta) }] }, key)
  } else if (isWallId(selection)) {
    run({ type: 'dragWall', id: selection, delta }, key)
  } else {
    const opening = plan.openings[selection]
    const wall = opening && structureOf(plan).footprints.get(opening.wallId)
    if (!opening || !wall) return
    const along = delta.x * wall.dir.x + delta.y * wall.dir.y
    if (Math.abs(along) > 0.01) run({ type: 'moveOpening', id: selection, wallId: opening.wallId, offset: opening.offset + along }, key)
  }
}

/** Steps through everything selectable, so the plan can be edited without a pointer. */
export function selectNext(step: 1 | -1): void {
  const { history, selection, select } = useEditor.getState()
  const { rooms, items, openings, walls } = history.plan
  const ids = [rooms, items, openings, walls].flatMap((table) => Object.values(table).map((entity) => entity.id))
  if (ids.length === 0) return
  const index = selection ? ids.indexOf(selection as (typeof ids)[number]) : -1
  select(ids[(index + step + ids.length) % ids.length] ?? null)
}
