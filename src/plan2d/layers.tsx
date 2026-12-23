import { memo, useMemo } from 'react'
import { FLOORS } from '../catalogue/surfaces.ts'
import { symbolFor, type SymbolShape } from '../catalogue/symbols.ts'
import type { WallFootprint } from '../geometry/joins.ts'
import type { Obstacle } from '../geometry/labelFit.ts'
import type { DetectedRoom } from '../geometry/rooms.ts'
import { formatArea, type UnitSystem } from '../geometry/units.ts'
import { openingSymbol, polygonPath } from '../plan/openingSymbol.ts'
import { layoutRoomLabel } from '../plan/roomLabels.ts'
import type { Item, Opening, Room, Wall } from '../plan/schema.ts'

/** Pixels. */
const LABEL_SIZE = 12

/**
 * The parts of the plan drawing. Each piece is memoised on the records it draws. Commands keep
 * every record they do not touch, so dragging one sofa re-renders one symbol.
 */

export const roomPath = (region: DetectedRoom): string => [region.outline, ...region.holes].map(polygonPath).join('')

export const RoomShape = memo(function RoomShape({ room, path, isSelected }: { room: Room; path: string; isSelected: boolean }) {
  return (
    <path
      className="room"
      data-id={room.id}
      d={path}
      fillRule="evenodd"
      fill={FLOORS[room.floor].hex}
      stroke={isSelected ? 'var(--accent)' : 'none'}
      strokeWidth={3}
    />
  )
})

interface RoomLabelProps {
  name: string
  region: DetectedRoom
  obstacles: readonly Obstacle[]
  scale: number
  units: UnitSystem
}

export const RoomLabel = memo(function RoomLabel({ name, region, obstacles, scale, units }: RoomLabelProps) {
  // Laid out for steps of zoom, so a label does not hop between spots while zooming.
  const step = 2 ** (Math.floor(Math.log2(scale) * 5) / 5)
  const area = formatArea(region.area, units)
  const label = useMemo(() => layoutRoomLabel(name, [area], region, LABEL_SIZE / step, obstacles), [name, area, region, step, obstacles])
  if (!label) return null
  const size = LABEL_SIZE / scale
  const middle = ((label.lines[0]?.y ?? 0) + (label.lines.at(-1)?.y ?? 0)) / 2
  return (
    <g textAnchor="middle" fontSize={size} stroke="var(--paper)" strokeOpacity={0.75} strokeWidth={3} strokeLinejoin="round" paintOrder="stroke">
      {label.lines.map((line) => (
        // Lines keep their distance on screen while the zoom is between two steps.
        <text key={line.y} x={label.x} y={middle + ((line.y - middle) * step) / scale} fontWeight={line.isName ? 600 : 400} className={line.isName ? undefined : 'figures'}>
          {line.text}
        </text>
      ))}
    </g>
  )
})

export const WallShape = memo(function WallShape({ wall, footprint, isSelected, isEditable }: { wall: Wall; footprint: WallFootprint; isSelected: boolean; isEditable: boolean }) {
  return (
    <path
      className="wall"
      data-id={isEditable ? wall.id : undefined}
      data-low={wall.height < 1500}
      data-editable={isEditable}
      data-selected={isSelected}
      d={polygonPath(footprint.polygon)}
    />
  )
})

export const OpeningShape = memo(function OpeningShape({ opening, footprint, isSelected, isEditable }: { opening: Opening; footprint: WallFootprint; isSelected: boolean; isEditable: boolean }) {
  const { gap, strokes } = openingSymbol(footprint, opening)
  return (
    <g className="opening" data-id={opening.id} data-editable={isEditable} data-selected={isSelected}>
      <path className="gap" d={polygonPath(gap)} />
      {strokes.map((stroke) => (
        <path key={stroke.d} className="stroke" data-weight={stroke.weight} d={stroke.d} />
      ))}
      {/* A wider invisible band, so a thin wall is still easy to hit. */}
      <path d={polygonPath(gap)} fill="transparent" stroke="transparent" strokeWidth={12} />
    </g>
  )
})

export function Shape({ shape }: { shape: SymbolShape }) {
  switch (shape.kind) {
    case 'rect':
      return <rect x={shape.x} y={shape.y} width={Math.max(0, shape.width)} height={Math.max(0, shape.height)} rx={shape.radius} />
    case 'ellipse':
      return <ellipse cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry} />
    case 'line':
      return <line x1={shape.x1} y1={shape.y1} x2={shape.x2} y2={shape.y2} />
  }
}

type SymbolItem = Pick<Item, 'type' | 'x' | 'y' | 'rotation' | 'width' | 'depth'>

export const ItemShape = memo(function ItemShape({ item, id, isSelected, hasConflict }: { item: SymbolItem; id: Item['id'] | null; isSelected: boolean; hasConflict: boolean }) {
  return (
    <g
      className="item"
      data-id={id ?? undefined}
      data-editable={id !== null}
      data-selected={isSelected}
      data-conflict={hasConflict}
      transform={`translate(${item.x} ${item.y}) rotate(${item.rotation})`}
    >
      {symbolFor(item.type, item.width, item.depth).map((shape, i) => (
        <Shape key={i} shape={shape} />
      ))}
    </g>
  )
})
