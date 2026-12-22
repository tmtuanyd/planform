import { Maximize, Minus, Plus } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { entryOf } from '../catalogue/catalogue.ts'
import { boundsOf } from '../geometry/polygon.ts'
import { gridStep } from '../geometry/units.ts'
import { isItemId } from '../plan/ids.ts'
import type { Plan } from '../plan/schema.ts'
import { findConflicts, itemOutline } from '../plan/solids.ts'
import { roomRegions, structureOf } from '../plan/structure.ts'
import { clearDraft } from '../store/draft.ts'
import { useEditor, usePlan } from '../store/editor.ts'
import { IconButton } from '../ui/controls.tsx'
import { DraftOverlay, LengthEntry } from './DraftOverlay.tsx'
import { ItemShape, OpeningShape, RoomLabel, roomPath, RoomShape, WallShape } from './layers.tsx'
import { SelectionOverlay } from './SelectionOverlay.tsx'
import { usePlanGestures } from './usePlanGestures.ts'
import { drawingScale, fitTo, zoomAt, type Size, type Viewport } from './viewport.ts'

const planBounds = (plan: Plan) => boundsOf([...Object.values(plan.nodes), ...Object.values(plan.items).flatMap(itemOutline)])

export function PlanCanvas({ canEditWalls }: { canEditWalls: boolean }) {
  const svg = useRef<SVGSVGElement>(null)
  const [size, setSize] = useState<Size | null>(null)
  const [viewport, setViewport] = useState<Viewport | null>(null)
  const plan = usePlan()
  const selection = useEditor((state) => state.selection)
  const units = useEditor((state) => state.units)
  const tool = useEditor((state) => state.tool)
  const ghost = useEditor((state) => state.ghost)

  const fit = useCallback((area: Size) => {
    const { plan: current } = useEditor.getState().history
    setViewport(fitTo(planBounds(current), area, Math.min(72, area.width * 0.09)))
  }, [])

  // Fit when the canvas first gets a size, and again when it changes a lot (split to full).
  useEffect(() => {
    const element = svg.current
    if (!element) return
    let fitted: Size | null = null
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      const next = { width: entry.contentRect.width, height: entry.contentRect.height }
      if (next.width === 0 || next.height === 0) return
      setSize(next)
      if (!fitted || Math.abs(next.width - fitted.width) > 120 || Math.abs(next.height - fitted.height) > 120) {
        fitted = next
        fit(next)
      }
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [fit])

  // Opening another plan brings a new drawing, so frame it.
  useEffect(
    () =>
      useEditor.subscribe((state, previous) => {
        const last = state.history.past.at(-1)
        const element = svg.current
        if (state.history === previous.history || last === previous.history.past.at(-1) || !element) return
        const wasOpened = last?.command.type === 'replace' || previous.history.past.at(-1)?.command.type === 'replace'
        if (wasOpened) fit({ width: element.clientWidth, height: element.clientHeight })
      }),
    [fit],
  )

  useEffect(() => clearDraft, [tool])

  const { footprints } = structureOf(plan)
  const regions = roomRegions(plan)
  const conflicts = useMemo(() => new Set(findConflicts(plan).flatMap((conflict) => conflict.items)), [plan])
  const view = viewport ?? { x: 0, y: 0, scale: 0.05 }
  const handlers = usePlanGestures({
    svg,
    viewport: view,
    setViewport: useCallback((update) => setViewport((current) => (current ? update(current) : current)), []),
    canEditWalls,
  })

  const zoom = (factor: number) => {
    if (size) setViewport(zoomAt(view, { x: size.width / 2, y: size.height / 2 }, factor))
  }
  const isSelecting = tool.kind === 'select'

  return (
    <div className="relative h-full w-full overflow-hidden bg-paper">
      <svg
        ref={svg}
        className="plan block h-full w-full outline-offset-[-3px]"
        style={{ cursor: isSelecting ? 'default' : 'crosshair' }}
        role="application"
        aria-label="Floor plan. Press N to step through rooms, furniture, openings and walls, and the arrow keys to move the selected one."
        tabIndex={0}
        data-testid="plan"
        {...handlers}
      >
        {viewport && size && (
          <>
            <Grid view={view} step={gridStep(units)} />
            <g transform={`scale(${view.scale}) translate(${-view.x} ${-view.y})`}>
              {regions.map(({ room, region }) => (
                <RoomShape key={room.id} room={room} path={roomPath(region)} isSelected={selection === room.id} />
              ))}
              {/* Rugs and other flat pieces go under everything that stands on them. */}
              {Object.values(plan.items)
                .sort((p, q) => layerOf(p.type) - layerOf(q.type))
                .map((item) => (
                  <ItemShape key={item.id} id={item.id} item={item} isSelected={selection === item.id} hasConflict={conflicts.has(item.id)} />
                ))}
              {Object.values(plan.walls).map((wall) => {
                const footprint = footprints.get(wall.id)
                return footprint && <WallShape key={wall.id} wall={wall} footprint={footprint} isSelected={selection === wall.id} isEditable={isSelecting && canEditWalls} />
              })}
              {Object.values(plan.openings).map((opening) => {
                const footprint = footprints.get(opening.wallId)
                return footprint && <OpeningShape key={opening.id} opening={opening} footprint={footprint} isSelected={selection === opening.id} isEditable={isSelecting} />
              })}
              {regions.map(({ room, region }) => {
                const bounds = boundsOf(region.outline)
                return (
                  bounds && <RoomLabel key={room.id} room={room} area={region.area} x={region.label.x} y={region.label.y} width={bounds.maxX - bounds.minX} scale={view.scale} units={units} />
                )
              })}
              {tool.kind === 'item' && ghost && (
                <g opacity={0.8}>
                  <ItemShape id={null} item={{ ...ghost, type: tool.type, width: entryOf(tool.type).width, depth: entryOf(tool.type).depth }} isSelected hasConflict={false} />
                </g>
              )}
              <SelectionOverlay plan={plan} scale={view.scale} canEditWalls={canEditWalls && isSelecting} />
              <DraftOverlay scale={view.scale} />
            </g>
          </>
        )}
      </svg>
      {size && <LengthEntry view={view} size={size} />}
      {Object.keys(plan.walls).length === 0 && isSelecting && <EmptyPlan canEditWalls={canEditWalls} hasItems={Object.keys(plan.items).length > 0} />}
      <div className="absolute bottom-3 left-3 flex items-center gap-0.5 rounded-lg border border-line bg-surface p-0.5">
        <IconButton label="Zoom out" onClick={() => zoom(1 / 1.3)}>
          <Minus />
        </IconButton>
        <span className="figures w-12 text-center text-soft" title="Drawing scale on this screen">
          1:{drawingScale(view)}
        </span>
        <IconButton label="Zoom in" onClick={() => zoom(1.3)}>
          <Plus />
        </IconButton>
        <IconButton label="Fit plan to view" onClick={() => size && fit(size)}>
          <Maximize />
        </IconButton>
      </div>
      <SelectionAnnouncer />
    </div>
  )
}

const layerOf = (type: Parameters<typeof entryOf>[0]): number => {
  const { stacking, elevation } = entryOf(type)
  return stacking === 'flat' ? 0 : elevation > 1000 ? 2 : 1
}

function Grid({ view, step }: { view: Viewport; step: number }) {
  // A metre is ten steps. For feet, four half-foot steps make a square two feet wide.
  const major = step === 100 ? 1000 : step * 4
  const hairline = (size: number) => `M${size} 0H0V${size}`
  const lines = (id: string, size: number, color: string) => (
    <pattern id={id} width={size} height={size} patternUnits="userSpaceOnUse" patternTransform={`scale(${view.scale}) translate(${-view.x} ${-view.y})`}>
      <path d={hairline(size)} fill="none" stroke={color} strokeWidth={1 / view.scale} style={{ vectorEffect: 'none' }} />
    </pattern>
  )
  return (
    <>
      <defs>
        {lines('grid-minor', step, 'var(--grid)')}
        {lines('grid-major', major, 'var(--grid-strong)')}
      </defs>
      {step * view.scale > 5 && <rect width="100%" height="100%" fill="url(#grid-minor)" />}
      <rect width="100%" height="100%" fill="url(#grid-major)" />
    </>
  )
}

function EmptyPlan({ canEditWalls, hasItems }: { canEditWalls: boolean; hasItems: boolean }) {
  const setTool = useEditor((state) => state.setTool)
  if (hasItems) return null
  if (!canEditWalls) {
    return <p className="pointer-events-none absolute inset-x-8 top-1/3 text-center text-base text-soft">This plan is empty. Open a sample from the menu, or draw walls on a larger screen.</p>
  }
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center">
      <div className="pointer-events-auto max-w-72 text-center">
        <p className="text-lg font-semibold">Draw the first room</p>
        <p className="mt-1 text-soft">Drag out a rectangle, or place walls corner by corner and type exact lengths.</p>
        <div className="mt-4 flex justify-center gap-2">
          <button type="button" className="rounded-md bg-accent px-3 py-1.5 font-medium text-accent-ink hover:bg-accent-hover" onClick={() => setTool({ kind: 'room' })}>
            Draw a room
          </button>
          <button type="button" className="rounded-md border border-line-strong bg-surface px-3 py-1.5 font-medium hover:bg-hover" onClick={() => setTool({ kind: 'wall' })}>
            Draw walls
          </button>
        </div>
      </div>
    </div>
  )
}

/** Tells screen readers what the N key has just selected. */
function SelectionAnnouncer() {
  const text = useEditor(({ selection, history: { plan } }) => {
    if (!selection) return ''
    if (isItemId(selection)) return entryOf(plan.items[selection]?.type ?? 'sofa').label
    const name = Object.values(plan.rooms).find((room) => room.id === selection)?.name
    return name ?? Object.values(plan.openings).find((opening) => opening.id === selection)?.kind ?? 'Wall'
  })
  return (
    <p className="sr-only" aria-live="polite">
      {text && `${text} selected`}
    </p>
  )
}
