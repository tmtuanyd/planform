import type { WallFootprint } from '../geometry/joins.ts'
import type { Polygon } from '../geometry/polygon.ts'
import { cross, sub, type Point } from '../geometry/vec.ts'
import type { Opening } from './schema.ts'
import { doorLeaves, openingOutline, wallPoint } from './solids.ts'

/** An SVG path in plan millimetres, with the drafting line weight it should be drawn in. */
export interface Stroke {
  d: string
  weight: 'thin' | 'thick' | 'dashed'
}

export interface OpeningSymbol {
  /** Clears the solid wall behind the opening. */
  gap: Polygon
  strokes: Stroke[]
}

const n = (value: number): string => String(Math.round(value * 100) / 100)
const at = (p: Point): string => `${n(p.x)} ${n(p.y)}`
const line = (a: Point, b: Point): string => `M${at(a)}L${at(b)}`
export const polygonPath = (polygon: Polygon): string => `M${polygon.map(at).join('L')}Z`

/** The conventional plan symbol for a door or window. The editor and the drawing export share it. */
export function openingSymbol(wall: WallFootprint, opening: Opening): OpeningSymbol {
  const gap = openingOutline(wall, opening)
  const [from, to] = [opening.offset - opening.width / 2, opening.offset + opening.width / 2]
  const half = wall.thickness / 2
  const jambs: Stroke[] = [from, to].map((s) => ({ d: line(wallPoint(wall, s, -half), wallPoint(wall, s, half)), weight: 'thick' }))
  const along = (sideways: number): string => line(wallPoint(wall, from, sideways), wallPoint(wall, to, sideways))

  if (opening.kind === 'window') {
    return { gap, strokes: [...jambs, { d: along(-half), weight: 'thin' }, { d: along(half), weight: 'thin' }, { d: along(0), weight: 'thin' }] }
  }
  switch (opening.style) {
    case 'open':
      return { gap, strokes: [...jambs, { d: along(-half), weight: 'dashed' }, { d: along(half), weight: 'dashed' }] }
    case 'sliding': {
      const overlap = opening.width * 0.04
      const panel = (start: number, end: number, sideways: number): Stroke => ({
        d: polygonPath([wallPoint(wall, start, sideways - 18), wallPoint(wall, end, sideways - 18), wallPoint(wall, end, sideways + 18), wallPoint(wall, start, sideways + 18)]),
        weight: 'thin',
      })
      return { gap, strokes: [...jambs, panel(from, opening.offset + overlap, -22), panel(opening.offset - overlap, to, 22)] }
    }
    case 'hinged':
    case 'double': {
      const swings = doorLeaves(wall, opening).flatMap(({ pivot, closed, open, width }): Stroke[] => {
        const isClockwise = cross(sub(closed, pivot), sub(open, pivot)) > 0
        return [
          { d: line(pivot, open), weight: 'thick' },
          { d: `M${at(closed)}A${n(width)} ${n(width)} 0 0 ${isClockwise ? 1 : 0} ${at(open)}`, weight: 'thin' },
        ]
      })
      return { gap, strokes: [...jambs, ...swings] }
    }
  }
}
