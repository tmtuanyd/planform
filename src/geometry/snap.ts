import { add, distance, projectOnLine, scale, sub, type Point } from './vec.ts'

export type SnapKind = 'corner' | 'wall' | 'align' | 'angle' | 'grid' | 'free'

export interface SnapResult {
  point: Point
  kind: SnapKind
  /** Lines to draw so the user can see why the point moved. */
  guides: { from: Point; to: Point }[]
}

export interface SnapContext {
  /** Corners the point may lock on to. */
  corners: readonly Point[]
  walls: readonly (readonly [Point, Point])[]
  /** The previous corner of the wall being drawn, for angle locking. */
  anchor: Point | null
  /** Grid spacing in mm. */
  grid: number
  /** How close counts as close, in mm. It shrinks as the user zooms in. */
  tolerance: number
}

const ANGLE_STEP = Math.PI / 12 // 15°
const roundTo = (value: number, step: number): number => Math.round(value / step) * step

/** Applies the strongest snap in reach: corner, then wall, then angle or alignment, then grid. */
export function snapPoint(raw: Point, context: SnapContext): SnapResult {
  const { corners, anchor, grid, tolerance } = context

  const corner = nearestBy(corners, tolerance, (c) => distance(c, raw))
  if (corner) return { point: corner, kind: 'corner', guides: [] }

  const onWall = snapToWall(raw, context)
  if (onWall) return onWall

  const alignX = nearestBy(corners, tolerance, (c) => Math.abs(c.x - raw.x))
  const alignY = nearestBy(corners, tolerance, (c) => Math.abs(c.y - raw.y))

  if (anchor) {
    const angle = Math.atan2(raw.y - anchor.y, raw.x - anchor.x)
    const locked = roundTo(angle, ANGLE_STEP)
    const reach = distance(anchor, raw)
    if (reach > 0 && Math.abs(Math.sin(angle - locked)) * reach <= tolerance) {
      const dir = tidy({ x: Math.cos(locked), y: Math.sin(locked) })
      // Along a locked direction, prefer lining up with an existing corner over a round length.
      const matchX = alignX && Math.abs(dir.x) > 0.2 ? (alignX.x - anchor.x) / dir.x : null
      const matchY = alignY && Math.abs(dir.y) > 0.2 ? (alignY.y - anchor.y) / dir.y : null
      const aligned = [
        { corner: alignX, reach: matchX },
        { corner: alignY, reach: matchY },
      ].find((m) => m.corner && m.reach !== null && m.reach > tolerance && Math.abs(m.reach - reach) <= tolerance)
      if (aligned?.corner && aligned.reach !== null) {
        const point = add(anchor, scale(dir, aligned.reach))
        return { point, kind: 'align', guides: [{ from: aligned.corner, to: point }] }
      }
      return { point: add(anchor, scale(dir, roundTo(reach, grid))), kind: 'angle', guides: [] }
    }
  }

  const point = { x: alignX?.x ?? roundTo(raw.x, grid), y: alignY?.y ?? roundTo(raw.y, grid) }
  const guides = [alignX, alignY].filter((c) => c !== null).map((from) => ({ from, to: point }))
  return { point, kind: guides.length > 0 ? 'align' : 'grid', guides }
}

function snapToWall(p: Point, { walls, anchor, grid, tolerance }: SnapContext): SnapResult | null {
  let best: { point: Point; away: number; along: number; wall: readonly [Point, Point] } | null = null
  for (const wall of walls) {
    const projection = projectOnLine(p, wall[0], wall[1])
    if (!projection || projection.away > tolerance) continue
    if (projection.along <= 0 || projection.along >= distance(wall[0], wall[1])) continue
    if (!best || projection.away < best.away) best = { ...projection, wall }
  }
  if (!best) return null
  const [a, b] = best.wall
  const size = distance(a, b)
  const dir = scale(sub(b, a), 1 / size)
  // Land square to the previous corner when that is within reach, otherwise on a round length.
  const square = anchor ? projectOnLine(anchor, a, b) : null
  const isSquare = square !== null && square.away > tolerance && Math.abs(square.along - best.along) <= tolerance
  const along = isSquare ? square.along : roundTo(best.along, grid)
  if (along <= 0 || along >= size) return { point: best.point, kind: 'wall', guides: [] }
  return { point: add(a, scale(dir, along)), kind: 'wall', guides: [] }
}

function nearestBy(points: readonly Point[], limit: number, measure: (p: Point) => number): Point | null {
  let best: Point | null = null
  let bestValue = limit
  for (const p of points) {
    const value = measure(p)
    if (value <= bestValue) {
      best = p
      bestValue = value
    }
  }
  return best
}

/** Removes floating point dust so that a horizontal wall is exactly horizontal. */
const tidy = (p: Point): Point => ({ x: Math.abs(p.x) < 1e-12 ? 0 : p.x, y: Math.abs(p.y) < 1e-12 ? 0 : p.y })
