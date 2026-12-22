import type { Polygon } from './polygon.ts'
import { add, direction, dot, lineIntersection, rightNormal, scale, sub, type Point } from './vec.ts'
import { type NodeId, type NodeMap, type Spoke, type SpokeMap, type WallId, type WallMap } from './wallGraph.ts'

/**
 * The points where the faces of two neighbouring walls meet at a corner, listed clockwise.
 * One point is a clean mitre. Two points are a bevel or a step: the first belongs to the wall
 * that comes first clockwise, the second to its neighbour.
 */
export type Corner = readonly [Point] | readonly [Point, Point]

/** `corners[i]` lies between spoke `i` and the next spoke clockwise. */
export type CornerMap = ReadonlyMap<NodeId, readonly Corner[]>

const rightFace = (s: Spoke): Point => add(s.from, scale(rightNormal(s.dir), s.wall.thickness / 2))
const leftFace = (s: Spoke): Point => add(s.from, scale(rightNormal(s.dir), -s.wall.thickness / 2))

function cornerBetween(first: Spoke, second: Spoke): Corner {
  const onFirst = rightFace(first)
  const onSecond = leftFace(second)
  const bevel = [onFirst, onSecond] as const
  if (first === second) return bevel
  const meeting = lineIntersection(onFirst, first.dir, onSecond, second.dir)
  if (!meeting) {
    const isFlush = Math.hypot(onFirst.x - onSecond.x, onFirst.y - onSecond.y) < 1e-6
    return isFlush ? [onFirst] : bevel
  }
  const turn = (second.angle - first.angle + 2 * Math.PI) % (2 * Math.PI)
  const reach = Math.max(
    Math.abs(dot(sub(meeting, first.from), first.dir)),
    Math.abs(dot(sub(meeting, first.from), second.dir)),
  )
  // Inside a tight angle the faces really do meet far from the corner. Outside it, or between
  // nearly straight walls of different thickness, a far meeting point would be a long spike.
  const isInsideAngle = turn < (150 * Math.PI) / 180
  const limit = isInsideAngle
    ? Math.min(first.length, second.length)
    : 1.5 * Math.max(first.wall.thickness, second.wall.thickness)
  return reach <= limit ? [meeting] : bevel
}

export function buildCorners(spokes: SpokeMap): CornerMap {
  const corners = new Map<NodeId, Corner[]>()
  for (const [node, list] of spokes) {
    corners.set(
      node,
      list.map((spoke, i) => cornerBetween(spoke, list[(i + 1) % list.length] ?? spoke)),
    )
  }
  return corners
}

/** One end of a wall. `right` and `left` are as seen when standing on the corner facing the wall. */
interface WallEnd {
  right: Point
  left: Point
  /**
   * The outline from `right` round to `left` across the end of the wall. Consecutive points
   * with `isExposed` form a visible end face; the others touch a neighbouring wall.
   */
  cap: { from: Point; to: Point; isExposed: boolean }[]
}

/**
 * The plan outline of one wall. All footprints together cover the walls exactly once: they
 * meet at corners without overlapping, so nothing flickers in 3D and areas add up.
 */
export interface WallFootprint {
  wallId: WallId
  a: Point
  b: Point
  /** Unit direction from a to b. */
  dir: Point
  length: number
  thickness: number
  /** Outline running clockwise on screen. */
  polygon: Polygon
  /** Faces as [near a, near b]. Left and right are as seen when walking from a to b. */
  left: readonly [Point, Point]
  right: readonly [Point, Point]
  startCap: WallEnd['cap']
  endCap: WallEnd['cap']
  /** The stretch, measured from a, where both faces are straight. Openings must stay inside it. */
  span: readonly [number, number]
}

function wallEnd(spokes: readonly Spoke[], corners: readonly Corner[], wallId: WallId): WallEnd | null {
  const index = spokes.findIndex((s) => s.wall.id === wallId)
  const spoke = spokes[index]
  const own = corners[index]
  const before = corners[(index - 1 + corners.length) % corners.length]
  if (!spoke || !own || !before) return null
  const right = own[0]
  const left = before[1] ?? before[0]
  if (spokes.length === 1) return { right, left, cap: [{ from: right, to: left, isExposed: true }] }
  // The bevel wedge between two walls is given to the first of them, so it is covered once.
  const wedge = own[1]
  const cap: WallEnd['cap'] = []
  if (wedge) cap.push({ from: right, to: wedge, isExposed: true })
  cap.push({ from: wedge ?? right, to: spoke.from, isExposed: false })
  cap.push({ from: spoke.from, to: left, isExposed: false })
  return { right, left, cap }
}

export function buildFootprints(
  nodes: NodeMap,
  walls: WallMap,
  spokes: SpokeMap,
  corners: CornerMap,
): Map<WallId, WallFootprint> {
  const footprints = new Map<WallId, WallFootprint>()
  for (const wall of Object.values(walls)) {
    const a = nodes[wall.a]
    const b = nodes[wall.b]
    const start = wallEnd(spokes.get(wall.a) ?? [], corners.get(wall.a) ?? [], wall.id)
    const end = wallEnd(spokes.get(wall.b) ?? [], corners.get(wall.b) ?? [], wall.id)
    const dir = a && b ? direction(a, b) : null
    if (!a || !b || !dir || !start || !end) continue
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    // Seen from b the wall runs the other way, so its left hand there is our right.
    const left = [start.left, end.right] as const
    const right = [start.right, end.left] as const
    const along = (p: Point) => dot(sub(p, a), dir)
    footprints.set(wall.id, {
      wallId: wall.id,
      a,
      b,
      dir,
      length,
      thickness: wall.thickness,
      polygon: [left[0], left[1], ...end.cap.slice(1).map((edge) => edge.from), right[1], right[0], ...start.cap.slice(1).map((edge) => edge.from)],
      left,
      right,
      startCap: start.cap,
      endCap: end.cap,
      span: [
        Math.max(0, along(left[0]), along(right[0])),
        Math.min(length, along(left[1]), along(right[1])),
      ],
    })
  }
  return footprints
}
