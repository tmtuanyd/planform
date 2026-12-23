import { cross, dot, rightNormal, sub, type Point } from './vec.ts'

export type Polygon = readonly Point[]

export interface Bounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export function boundsOf(points: Iterable<Point>): Bounds | null {
  let bounds: Bounds | null = null
  for (const { x, y } of points) {
    if (!bounds) bounds = { minX: x, minY: y, maxX: x, maxY: y }
    bounds.minX = Math.min(bounds.minX, x)
    bounds.minY = Math.min(bounds.minY, y)
    bounds.maxX = Math.max(bounds.maxX, x)
    bounds.maxY = Math.max(bounds.maxY, y)
  }
  return bounds
}

export const boundsOverlap = (a: Bounds, b: Bounds, margin: number): boolean =>
  a.minX <= b.maxX + margin && b.minX <= a.maxX + margin && a.minY <= b.maxY + margin && b.minY <= a.maxY + margin

export const isWithin = (bounds: Bounds, p: Point): boolean => p.x >= bounds.minX && p.x <= bounds.maxX && p.y >= bounds.minY && p.y <= bounds.maxY

/** Every edge of the closed loop, starting with the one from the last vertex to the first. */
export function* edgesOf(polygon: Polygon): Generator<[Point, Point]> {
  let previous = polygon.at(-1)
  if (!previous) return
  for (const point of polygon) {
    yield [previous, point]
    previous = point
  }
}

/** Positive for polygons that run clockwise on screen. */
export function signedArea(polygon: Polygon): number {
  let twice = 0
  for (const [a, b] of edgesOf(polygon)) twice += cross(a, b)
  return twice / 2
}

// The next two run hundreds of times per room while a wall is dragged, so they use plain loops
// over coordinates instead of edgesOf() and the vector helpers. See docs/quality.md.

export function containsPoint(polygon: Polygon, p: Point): boolean {
  let inside = false
  let a = polygon.at(-1)
  for (const b of polygon) {
    if (a && a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
    a = b
  }
  return inside
}

function squaredDistanceToRing(ring: Polygon, p: Point): number {
  let nearest = Infinity
  let a = ring.at(-1)
  for (const b of ring) {
    if (a) {
      const [dx, dy] = [b.x - a.x, b.y - a.y]
      const size = dx * dx + dy * dy
      const t = size === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / size))
      const x = a.x + t * dx - p.x
      const y = a.y + t * dy - p.y
      nearest = Math.min(nearest, x * x + y * y)
    }
    a = b
  }
  return nearest
}

/** Distance to the outline: positive inside the shape, negative outside it or inside a hole. */
export function clearance(outline: Polygon, holes: readonly Polygon[], p: Point): number {
  let nearest = squaredDistanceToRing(outline, p)
  for (const hole of holes) nearest = Math.min(nearest, squaredDistanceToRing(hole, p))
  const isInside = containsPoint(outline, p) && !holes.some((hole) => containsPoint(hole, p))
  return isInside ? Math.sqrt(nearest) : -Math.sqrt(nearest)
}

/**
 * A point well inside the shape, for placing a label. A centroid can fall outside an L-shaped
 * room, so this samples a grid and refines around the best sample.
 */
export function labelPoint(outline: Polygon, holes: readonly Polygon[]): Point {
  const bounds = boundsOf(outline)
  if (!bounds) return { x: 0, y: 0 }
  let best: Point = { x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2 }
  // The exact centre wins ties, so labels in rectangular rooms do not drift.
  let bestScore = clearance(outline, holes, best) + 1
  let stepX = (bounds.maxX - bounds.minX) / 8
  let stepY = (bounds.maxY - bounds.minY) / 8
  for (let round = 0; round < 4; round++) {
    const centre = best
    for (let i = -4; i <= 4; i++) {
      for (let j = -4; j <= 4; j++) {
        const candidate = { x: centre.x + i * stepX, y: centre.y + j * stepY }
        const score = clearance(outline, holes, candidate)
        if (score > bestScore) {
          best = candidate
          bestScore = score
        }
      }
    }
    stepX /= 4
    stepY /= 4
  }
  return best
}

/**
 * How far two convex polygons overlap, measured along the axis of least overlap
 * (separating axis theorem). Zero when they only touch or are apart.
 */
export function convexOverlap(a: Polygon, b: Polygon): number {
  let least = Infinity
  for (const polygon of [a, b]) {
    for (const [p, q] of edgesOf(polygon)) {
      const edge = sub(q, p)
      const size = Math.hypot(edge.x, edge.y)
      if (size < 1e-6) continue
      const normal = rightNormal(edge)
      const [minA, maxA] = extentAlong(a, normal)
      const [minB, maxB] = extentAlong(b, normal)
      const overlap = (Math.min(maxA, maxB) - Math.max(minA, minB)) / size
      if (overlap <= 0) return 0
      least = Math.min(least, overlap)
    }
  }
  return least
}

function extentAlong(polygon: Polygon, axis: Point): [number, number] {
  let min = Infinity
  let max = -Infinity
  for (const p of polygon) {
    const value = dot(p, axis)
    min = Math.min(min, value)
    max = Math.max(max, value)
  }
  return [min, max]
}
