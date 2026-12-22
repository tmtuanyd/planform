import { formatLength, type UnitSystem } from '../geometry/units.ts'
import { distance, midpoint, rotate, type Point } from '../geometry/vec.ts'
import { endsOf } from '../plan/graphEdits.ts'
import { isItemId, isNodeId, isWallId } from '../plan/ids.ts'
import type { Plan } from '../plan/schema.ts'
import { useEditor } from '../store/editor.ts'

/** A length written along a line, always readable from the bottom or the right of the sheet. */
export function LengthLabel({ from, to, scale, units, offset }: { from: Point; to: Point; scale: number; units: UnitSystem; offset: number }) {
  const length = distance(from, to)
  if (length * scale < 36) return null
  const centre = midpoint(from, to)
  let angle = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI
  if (angle > 90) angle -= 180
  if (angle <= -90) angle += 180
  const text = formatLength(length, units)
  const width = text.length * 6.4 + 10
  return (
    <g transform={`translate(${centre.x} ${centre.y}) rotate(${angle}) scale(${1 / scale}) translate(0 ${-offset * scale - 13})`} pointerEvents="none">
      <rect x={-width / 2} y={-9} width={width} height={18} rx={4} fill="var(--accent)" />
      <text className="figures" y={4} fontSize={11.5} fontWeight={600} textAnchor="middle" style={{ fill: 'var(--accent-ink)' }}>
        {text}
      </text>
    </g>
  )
}

/** Handles and dimensions for whatever is selected. */
export function SelectionOverlay({ plan, scale, canEditWalls }: { plan: Plan; scale: number; canEditWalls: boolean }) {
  const selection = useEditor((state) => state.selection)
  const units = useEditor((state) => state.units)
  const wall = selection && isWallId(selection) ? plan.walls[selection] : undefined
  const item = selection && isItemId(selection) ? plan.items[selection] : undefined
  const measured = Object.values(plan.walls).filter((w) => w.id === selection || (selection && isNodeId(selection) && (w.a === selection || w.b === selection)))
  const handle = item && rotate({ x: 0, y: item.depth / 2 + 26 / scale }, (item.rotation * Math.PI) / 180)

  return (
    <>
      {canEditWalls &&
        Object.values(plan.nodes).map((node) => (
          <circle
            key={node.id}
            className="corner"
            data-id={node.id}
            data-shown={node.id === selection || node.id === wall?.a || node.id === wall?.b}
            cx={node.x}
            cy={node.y}
            r={6 / scale}
          />
        ))}
      {measured.map((w) => {
        const [from, to] = endsOf(plan, w)
        return <LengthLabel key={w.id} from={from} to={to} scale={scale} units={units} offset={w.thickness / 2} />
      })}
      {item && handle && (
        <g data-rotate={item.id} style={{ cursor: 'grab' }}>
          <line x1={item.x} y1={item.y} x2={item.x + handle.x} y2={item.y + handle.y} stroke="var(--accent)" strokeWidth={1} pointerEvents="none" />
          <circle cx={item.x + handle.x} cy={item.y + handle.y} r={18 / scale} fill="transparent" />
          <circle cx={item.x + handle.x} cy={item.y + handle.y} r={5.5 / scale} fill="var(--paper)" stroke="var(--accent)" strokeWidth={1.5} />
        </g>
      )}
    </>
  )
}
