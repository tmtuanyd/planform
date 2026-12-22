import type { WallFootprint } from './joins.ts'
import type { Polygon } from './polygon.ts'
import { add, cross, dot, midpoint, scale, sub, type Point } from './vec.ts'

export interface Placement extends Point {
  /** Degrees, clockwise on screen. */
  rotation: number
}

interface Face {
  origin: Point
  dir: Point
  /** Unit normal pointing away from the wall. */
  normal: Point
  length: number
}

function* facesOf(walls: Iterable<WallFootprint>): Generator<Face> {
  for (const wall of walls) {
    const right = { x: -wall.dir.y, y: wall.dir.x }
    const half = wall.thickness / 2
    yield { origin: add(wall.a, scale(right, half)), dir: wall.dir, normal: right, length: wall.length }
    yield { origin: add(wall.a, scale(right, -half)), dir: wall.dir, normal: scale(right, -1), length: wall.length }
  }
}

/** Stands a piece with its back to the nearest wall face within `reach` of its back edge. */
export function placeAgainstWall(at: Point, depth: number, walls: Iterable<WallFootprint>, reach: number): Placement | null {
  let best: { gap: number; placement: Placement } | null = null
  for (const { origin, dir, normal, length } of facesOf(walls)) {
    const along = dot(sub(at, origin), dir)
    const away = dot(sub(at, origin), normal)
    const gap = away - depth / 2
    if (along < 0 || along > length || away < 0 || gap > reach) continue
    if (best && Math.abs(gap) >= Math.abs(best.gap)) continue
    const centre = add(add(origin, scale(dir, along)), scale(normal, depth / 2))
    const rotation = (Math.atan2(-normal.x, normal.y) * 180) / Math.PI
    best = { gap, placement: { ...centre, rotation: (Math.round(rotation * 10) / 10 + 360) % 360 } }
  }
  return best?.placement ?? null
}

/**
 * The small shift that makes an outline touch the walls it is almost touching. It applies up
 * to two walls, so furniture drops neatly into a corner.
 */
export function flushToWalls(outline: Polygon, walls: Iterable<WallFootprint>, tolerance: number): Point {
  const [first, , third] = outline
  if (!first || !third) return { x: 0, y: 0 }
  const centre = midpoint(first, third)
  const contacts: { shift: Point; normal: Point; size: number }[] = []
  for (const { origin, dir, normal, length } of facesOf(walls)) {
    if (dot(sub(centre, origin), normal) < 0) continue
    const alongs = outline.map((p) => dot(sub(p, origin), dir))
    if (Math.max(...alongs) < 0 || Math.min(...alongs) > length) continue
    const gap = Math.min(...outline.map((p) => dot(sub(p, origin), normal)))
    if (Math.abs(gap) <= tolerance) contacts.push({ shift: scale(normal, -gap), normal, size: Math.abs(gap) })
  }
  contacts.sort((p, q) => p.size - q.size)
  const [main] = contacts
  if (!main) return { x: 0, y: 0 }
  const side = contacts.find((contact) => Math.abs(cross(contact.normal, main.normal)) > 0.9)
  return side ? add(main.shift, side.shift) : main.shift
}
