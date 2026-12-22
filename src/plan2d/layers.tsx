import { memo } from 'react'
import { FLOORS } from '../catalogue/surfaces.ts'
import { symbolFor, type SymbolShape } from '../catalogue/symbols.ts'
import type { WallFootprint } from '../geometry/joins.ts'
import type { DetectedRoom } from '../geometry/rooms.ts'
import { formatArea, type UnitSystem } from '../geometry/units.ts'
import { openingSymbol, polygonPath } from '../plan/openingSymbol.ts'
import type { Item, Opening, Room, Wall } from '../plan/schema.ts'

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

export const RoomLabel = memo(function RoomLabel({ room, area, x, y, scale, units, width }: { room: Room; area: number; x: number; y: number; scale: number; units: UnitSystem; width: number }) {
  // Skip labels that would spill far outside a small room at this zoom.
  if (width * scale < 44) return null
  const size = 12 / scale
  return (
    <text x={x} y={y} textAnchor="middle" fontSize={size} stroke="var(--paper)" strokeOpacity={0.75} strokeWidth={3} strokeLinejoin="round" paintOrder="stroke">
      <tspan x={x} fontWeight={600}>
        {room.name}
      </tspan>
      <tspan x={x} dy={size * 1.3} className="figures">
        {formatArea(area, units)}
      </tspan>
    </text>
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
