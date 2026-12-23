import { boundsOf, containsPoint, edgesOf, type Bounds, type Polygon } from './polygon.ts'
import type { Point } from './vec.ts'

export interface Obstacle extends Bounds {
  /** How much it matters to keep text off it, from 0 to 1. */
  weight: number
}

export interface LabelSpot {
  /** The middle of the text box. */
  at: Point
  /** 0 for a clear spot in the middle of the room. Grows with what the text would cover. */
  cost: number
}

const SAMPLES = 24
/** Moving a label across the whole room is as bad as covering this share of its box. */
const DRIFT_COST = 0.25

const boxAround = (at: Point, width: number, height: number): Bounds => ({
  minX: at.x - width / 2,
  minY: at.y - height / 2,
  maxX: at.x + width / 2,
  maxY: at.y + height / 2,
})

const sharedArea = (a: Bounds, b: Bounds): number =>
  Math.max(0, Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX)) * Math.max(0, Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY))

/** True when any part of the segment lies inside the box (Liang–Barsky clipping). */
export function crossesBox([a, b]: readonly [Point, Point], box: Bounds): boolean {
  let from = 0
  let to = 1
  const clip = (start: number, delta: number, min: number, max: number): boolean => {
    if (delta === 0) return start > min && start < max
    const near = (min - start) / delta
    const far = (max - start) / delta
    from = Math.max(from, Math.min(near, far))
    to = Math.min(to, Math.max(near, far))
    return from < to
  }
  return clip(a.x, b.x - a.x, box.minX, box.maxX) && clip(a.y, b.y - a.y, box.minY, box.maxY)
}

/**
 * Finds where in a room a text box hides the least, staying near the preferred point when that
 * costs nothing. Returns null when the box does not fit in the room at all.
 */
export function placeLabel(rings: readonly Polygon[], preferred: Point, width: number, height: number, obstacles: readonly Obstacle[]): LabelSpot | null {
  const [outline] = rings
  const room = outline && boundsOf(outline)
  if (!room) return null
  const nearby = obstacles.filter((obstacle) => sharedArea(obstacle, room) > 0)
  const edges = rings.flatMap((ring) => [...edgesOf(ring)])
  const span = Math.hypot(room.maxX - room.minX, room.maxY - room.minY)

  let best: LabelSpot | null = null
  const consider = (at: Point) => {
    const box = boxAround(at, width, height)
    let cost = (DRIFT_COST * Math.hypot(at.x - preferred.x, at.y - preferred.y)) / span
    for (const obstacle of nearby) cost += (obstacle.weight * sharedArea(obstacle, box)) / (width * height)
    // The fit test is the slow part, so it only runs for spots that would win.
    if (best && cost >= best.cost) return
    if (!containsPoint(outline, at) || edges.some((edge) => crossesBox(edge, box))) return
    if (rings.slice(1).some((hole) => containsPoint(hole, at))) return
    best = { at, cost }
  }

  consider(preferred)
  const [x, y] = [room.minX + width / 2, room.minY + height / 2]
  const [stepX, stepY] = [(room.maxX - width / 2 - x) / SAMPLES, (room.maxY - height / 2 - y) / SAMPLES]
  if (stepX < 0 || stepY < 0) return best
  for (let i = 0; i <= SAMPLES; i++) {
    for (let j = 0; j <= SAMPLES; j++) consider({ x: x + i * stepX, y: y + j * stepY })
  }
  return best
}
