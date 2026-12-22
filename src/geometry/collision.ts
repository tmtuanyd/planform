import { boundsOf, containsPoint, edgesOf, type Bounds, type Polygon } from './polygon.ts'
import { add, direction, distance, nearestOnSegment, scale, type Point } from './vec.ts'

/** A convex solid that a walking person cannot enter. */
export interface Blocker {
  readonly polygon: Polygon
  readonly bounds: Bounds
}

export function makeBlocker(polygon: Polygon): Blocker | null {
  const bounds = boundsOf(polygon)
  return bounds ? { polygon, bounds } : null
}

/** The shortest move that takes a circle out of a solid, or null when it is already clear. */
function pushOut(centre: Point, radius: number, { polygon, bounds }: Blocker): Point | null {
  if (
    centre.x + radius <= bounds.minX ||
    centre.x - radius >= bounds.maxX ||
    centre.y + radius <= bounds.minY ||
    centre.y - radius >= bounds.maxY
  )
    return null
  let nearest: Point | null = null
  let nearestDistance = Infinity
  let nearestEdge: [Point, Point] | null = null
  for (const [a, b] of edgesOf(polygon)) {
    const candidate = nearestOnSegment(centre, a, b)
    const d = distance(centre, candidate)
    if (d < nearestDistance) {
      nearest = candidate
      nearestDistance = d
      nearestEdge = [a, b]
    }
  }
  if (!nearest || !nearestEdge) return null
  if (containsPoint(polygon, centre)) {
    const out = direction(centre, nearest) ?? edgeNormal(nearestEdge)
    return scale(out, nearestDistance + radius)
  }
  if (nearestDistance >= radius) return null
  const out = direction(nearest, centre) ?? edgeNormal(nearestEdge)
  return scale(out, radius - nearestDistance)
}

/** Outward normal of an edge on an outline that runs clockwise on screen. */
function edgeNormal([a, b]: [Point, Point]): Point {
  const d = direction(a, b) ?? { x: 1, y: 0 }
  return { x: d.y, y: -d.x }
}

/**
 * Walks a circle from `from` by `step`, sliding along anything solid. The step is divided so
 * that a slow frame cannot carry the walker through a wall.
 */
export function walk(from: Point, step: Point, radius: number, blockers: readonly Blocker[]): Point {
  const parts = Math.max(1, Math.ceil(Math.hypot(step.x, step.y) / (radius / 2)))
  const part = scale(step, 1 / parts)
  let position = from
  for (let i = 0; i < parts; i++) {
    const settled = findClearSpot(add(position, part), radius, blockers)
    // Being pushed further than the walker tried to move means it is wedged, so it stays put.
    if (!settled || distance(settled, position) > radius) return position
    position = settled
  }
  return position
}

/** Resolves all contacts at a position, or null when there is no free place close by. */
export function findClearSpot(centre: Point, radius: number, blockers: readonly Blocker[]): Point | null {
  let position = centre
  for (let round = 0; round < 6; round++) {
    let isClear = true
    for (const blocker of blockers) {
      const push = pushOut(position, radius, blocker)
      if (!push || Math.hypot(push.x, push.y) < 0.01) continue
      position = add(position, push)
      isClear = false
    }
    if (isClear) return position
  }
  return null
}
