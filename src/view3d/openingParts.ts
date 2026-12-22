import type { WallFootprint } from '../geometry/joins.ts'
import { add, midpoint, rotate, sub, type Point } from '../geometry/vec.ts'
import type { Opening } from '../plan/schema.ts'
import { doorLeaves, wallPoint } from '../plan/solids.ts'

/** An upright box in plan millimetres, turned by `angle` (clockwise seen from above). */
export interface Bar {
  material: 'joinery' | 'timber' | 'steel' | 'glass'
  centre: Point
  angle: number
  length: number
  thickness: number
  low: number
  high: number
}

const FRAME = 45
const LEAF = 40
const OPEN_ANGLE = (82 * Math.PI) / 180

/** Frames, leaves and glass for a door or window, as boxes. Pure, so it can be tested. */
export function openingParts(wall: WallFootprint, opening: Opening): Bar[] {
  const angle = Math.atan2(wall.dir.y, wall.dir.x)
  const from = opening.offset - opening.width / 2
  const to = opening.offset + opening.width / 2
  const sill = opening.kind === 'window' ? opening.sill : 0
  const head = sill + opening.height
  const bar = (material: Bar['material'], start: number, end: number, low: number, high: number, thickness: number, sideways = 0): Bar => ({
    material,
    centre: wallPoint(wall, (start + end) / 2, sideways),
    angle,
    length: end - start,
    thickness,
    low,
    high,
  })
  /** A glazed panel: a frame all round with glass inside it. */
  const panel = (start: number, end: number, low: number, high: number, sideways: number): Bar[] => [
    bar('joinery', start, start + FRAME, low, high, 55, sideways),
    bar('joinery', end - FRAME, end, low, high, 55, sideways),
    bar('joinery', start + FRAME, end - FRAME, high - FRAME, high, 55, sideways),
    bar('joinery', start + FRAME, end - FRAME, low, low + FRAME, 55, sideways),
    bar('glass', start + FRAME, end - FRAME, low + FRAME, high - FRAME, 10, sideways),
  ]

  if (opening.kind === 'window') {
    const lights = Math.max(1, Math.round(opening.width / 1100))
    const size = opening.width / lights
    const panes = Array.from({ length: lights }, (_, i) => panel(from + i * size, from + (i + 1) * size, sill, head, 0))
    return [...panes.flat(), bar('joinery', from - 20, to + 20, sill - 25, sill, wall.thickness + 50)]
  }

  const casing = [
    bar('timber', from, to, -20, 2, wall.thickness),
    bar('joinery', from, from + 22, 0, head, wall.thickness + 16),
    bar('joinery', to - 22, to, 0, head, wall.thickness + 16),
    bar('joinery', from, to, head - 22, head, wall.thickness + 16),
  ]
  switch (opening.style) {
    case 'open':
      return casing
    case 'sliding':
      // Shown half open: the moving panel is parked next to the fixed one.
      return [...casing, ...panel(opening.offset - 20, to, 2, head - 22, 28), ...panel(opening.offset - 60, to - 40, 2, head - 22, -28)]
    case 'hinged':
    case 'double':
      return [
        ...casing,
        ...doorLeaves(wall, opening).flatMap(({ pivot, closed, open, width }): Bar[] => {
          const closedDir = sub(closed, pivot)
          const turn = Math.sign(closedDir.x * (open.y - pivot.y) - closedDir.y * (open.x - pivot.x))
          const reach = rotate(closedDir, turn * OPEN_ANGLE)
          const tip = add(pivot, reach)
          const leafAngle = Math.atan2(reach.y, reach.x)
          const handle = add(pivot, { x: reach.x * 0.92, y: reach.y * 0.92 })
          return [
            { material: 'joinery', centre: midpoint(pivot, tip), angle: leafAngle, length: width - 24, thickness: LEAF, low: 8, high: head - 26 },
            { material: 'steel', centre: handle, angle: leafAngle, length: 110, thickness: LEAF + 70, low: 990, high: 1008 },
          ]
        }),
      ]
  }
}

/** Trims bars to a cutting height, dropping those entirely above it. */
export const cutBars = (bars: readonly Bar[], height: number): Bar[] =>
  bars.filter((bar) => bar.low < height).map((bar) => (bar.high > height ? { ...bar, high: height } : bar))
