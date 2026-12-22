import { useEffect, useRef } from 'react'
import { formatLength } from '../geometry/units.ts'
import { distance, midpoint, type Point } from '../geometry/vec.ts'
import { polygonPath } from '../plan/openingSymbol.ts'
import { placeWallByLength } from '../store/actions.ts'
import { clearDraft, useDraft } from '../store/draft.ts'
import { useEditor } from '../store/editor.ts'
import { LengthLabel } from './SelectionOverlay.tsx'
import { toScreen, type Size, type Viewport } from './viewport.ts'

/** The wall or room being drawn, with the guides that explain where it snapped. */
export function DraftOverlay({ scale }: { scale: number }) {
  const { anchor, cursor } = useDraft()
  const tool = useEditor((state) => state.tool.kind)
  const units = useEditor((state) => state.units)
  const thickness = useEditor((state) => state.wallShape.thickness)
  if (!cursor || (tool !== 'wall' && tool !== 'room')) return null
  const { point, kind, guides } = cursor
  const r = 5 / scale

  return (
    <g pointerEvents="none" stroke="var(--accent)" fill="none">
      {guides.map((guide, i) => (
        <line key={i} x1={guide.from.x} y1={guide.from.y} x2={guide.to.x} y2={guide.to.y} strokeDasharray="3 4" />
      ))}
      {anchor && tool === 'wall' && (
        <line x1={anchor.x} y1={anchor.y} x2={point.x} y2={point.y} strokeOpacity={0.35} strokeWidth={thickness} style={{ vectorEffect: 'none' }} />
      )}
      {anchor && tool === 'wall' && <line x1={anchor.x} y1={anchor.y} x2={point.x} y2={point.y} strokeWidth={1.5} />}
      {anchor && tool === 'room' && <RoomDraft from={anchor} to={point} scale={scale} units={units} />}
      {kind === 'corner' ? <rect x={point.x - r} y={point.y - r} width={2 * r} height={2 * r} fill="var(--paper)" strokeWidth={2} /> : <circle cx={point.x} cy={point.y} r={r} fill="var(--paper)" strokeWidth={kind === 'wall' ? 2 : 1.25} />}
    </g>
  )
}

function RoomDraft({ from, to, scale, units }: { from: Point; to: Point; scale: number; units: 'metric' | 'imperial' }) {
  const top = Math.min(from.y, to.y)
  const left = Math.min(from.x, to.x)
  const corners = [from, { x: to.x, y: from.y }, to, { x: from.x, y: to.y }]
  return (
    <>
      <path d={polygonPath(corners)} fill="var(--accent)" fillOpacity={0.08} strokeWidth={2} />
      <g stroke="none">
        <LengthLabel from={{ x: left, y: top }} to={{ x: Math.max(from.x, to.x), y: top }} scale={scale} units={units} offset={0} />
        <LengthLabel from={{ x: left, y: Math.max(from.y, to.y) }} to={{ x: left, y: top }} scale={scale} units={units} offset={0} />
      </g>
    </>
  )
}

/** The live length of the wall being drawn. Typing a number replaces it, Enter builds the wall. */
export function LengthEntry({ view, size }: { view: Viewport; size: Size }) {
  const { anchor, cursor, typed } = useDraft()
  const units = useEditor((state) => state.units)
  const tool = useEditor((state) => state.tool.kind)
  const input = useRef<HTMLInputElement>(null)
  const isDrawing = tool === 'wall' && anchor !== null

  useEffect(() => {
    if (!isDrawing) return
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.metaKey || event.ctrlKey || !/^[\d.,]$/.test(event.key)) return
      event.preventDefault()
      useDraft.setState({ typed: event.key })
      input.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isDrawing])

  if (!isDrawing || !cursor) return null
  const middle = toScreen(view, midpoint(anchor, cursor.point))
  const left = Math.min(Math.max(middle.x + 16, 8), size.width - 120)
  const top = Math.min(Math.max(middle.y + 16, 8), size.height - 44)

  return (
    <form
      className="absolute flex items-center rounded-md bg-accent text-accent-ink shadow-pop"
      style={{ left, top }}
      onSubmit={(event) => {
        event.preventDefault()
        if (typed !== null && placeWallByLength(typed)) input.current?.blur()
        else input.current?.select()
      }}
    >
      <input
        ref={input}
        aria-label="Wall length"
        inputMode="decimal"
        className="figures w-24 rounded-md bg-transparent px-2 py-1 text-center font-semibold outline-offset-0"
        value={typed ?? formatLength(distance(anchor, cursor.point), units)}
        onFocus={(event) => typed === null && event.target.select()}
        onChange={(event) => useDraft.setState({ typed: event.target.value })}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return
          event.stopPropagation()
          if (typed === null) clearDraft()
          else useDraft.setState({ typed: null })
          event.currentTarget.blur()
        }}
      />
    </form>
  )
}
