import earcut from 'earcut'
import type { WallFootprint } from './joins.ts'
import type { Polygon } from './polygon.ts'
import { add, scale, type Point } from './vec.ts'

/** Which part of the wall a triangle belongs to, so each room can paint its own side. */
export const Surface = { left: 0, right: 1, top: 2, reveal: 3 } as const
export type SurfaceTag = (typeof Surface)[keyof typeof Surface]

/** A hole through the wall. All values are in mm; `from` and `to` are measured along the wall. */
export interface WallVoid {
  from: number
  to: number
  sill: number
  head: number
}

/** Unindexed triangles in metres with y up, ready for a GPU buffer. */
export interface MeshData {
  positions: Float32Array
  normals: Float32Array
  /** One surface tag per vertex. */
  tags: Uint8Array
}

type Vec3 = readonly [number, number, number]

/** Plan point plus height (mm) to a 3D position (m). */
export const toWorld = (p: Point, z: number): Vec3 => [p.x / 1000, z / 1000, p.y / 1000]

export class MeshBuilder {
  private readonly positions: number[] = []
  private readonly normals: number[] = []
  private readonly tags: number[] = []

  /** Adds a triangle, turning it so that its front faces along `normal`. */
  triangle(a: Vec3, b: Vec3, c: Vec3, normal: Vec3, tag: SurfaceTag): void {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const
    const facing =
      (u[1] * v[2] - u[2] * v[1]) * normal[0] + (u[2] * v[0] - u[0] * v[2]) * normal[1] + (u[0] * v[1] - u[1] * v[0]) * normal[2]
    if (Math.abs(facing) < 1e-12) return
    this.positions.push(...a, ...(facing > 0 ? b : c), ...(facing > 0 ? c : b))
    for (let i = 0; i < 3; i++) {
      this.normals.push(...normal)
      this.tags.push(tag)
    }
  }

  /** A vertical rectangle standing on the plan segment p-q, facing `normal`. */
  upright(p: Point, q: Point, low: number, high: number, normal: Point, tag: SurfaceTag): void {
    if (high - low < 1e-6) return
    const facing: Vec3 = [normal.x, 0, normal.y]
    this.triangle(toWorld(p, low), toWorld(q, low), toWorld(q, high), facing, tag)
    this.triangle(toWorld(p, low), toWorld(q, high), toWorld(p, high), facing, tag)
  }

  /** A horizontal polygon at height z. */
  level(polygon: Polygon, holes: readonly Polygon[], z: number, facing: 'up' | 'down', tag: SurfaceTag): void {
    const points = [...polygon, ...holes.flat()]
    const holeStarts: number[] = []
    let start = polygon.length
    for (const hole of holes) {
      holeStarts.push(start)
      start += hole.length
    }
    const triangles = earcut(points.flatMap((p) => [p.x, p.y]), holeStarts)
    const normal: Vec3 = [0, facing === 'up' ? 1 : -1, 0]
    for (let i = 0; i < triangles.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => points[triangles[i + k] ?? -1])
      if (a && b && c) this.triangle(toWorld(a, z), toWorld(b, z), toWorld(c, z), normal, tag)
    }
  }

  build(): MeshData {
    return {
      positions: new Float32Array(this.positions),
      normals: new Float32Array(this.normals),
      tags: new Uint8Array(this.tags),
    }
  }
}

/** Outward normal of an edge on an outline that runs clockwise on screen. */
function outward(from: Point, to: Point): Point {
  const size = Math.hypot(to.x - from.x, to.y - from.y) || 1
  return { x: (to.y - from.y) / size, y: -(to.x - from.x) / size }
}

/**
 * Builds a solid wall with real openings, without boolean operations: the wall is cut into
 * vertical columns at the sides of each opening, and each column is filled only where it is
 * solid. `voids` must be inside the footprint's straight span and must not overlap.
 */
export function buildWallMesh(wall: WallFootprint, height: number, voids: readonly WallVoid[]): MeshData {
  const mesh = new MeshBuilder()
  const cuts = [...voids].sort((p, q) => p.from - q.from)
  // Splitting every column at every sill and head height keeps neighbouring triangles vertex
  // to vertex, which avoids pinholes along the joins.
  const levels = [...new Set(cuts.flatMap((cut) => [cut.sill, cut.head]))].filter((z) => z > 0 && z < height).sort((p, q) => p - q)
  const layers = (low: number, high: number): [number, number][] => {
    const stops = [low, ...levels.filter((z) => z > low && z < high), high]
    return stops.slice(1).map((stop, i) => [stops[i] ?? low, stop])
  }
  const half = scale({ x: -wall.dir.y, y: wall.dir.x }, wall.thickness / 2)
  const rightAt = (s: number): Point => add(add(wall.a, scale(wall.dir, s)), half)
  const leftAt = (s: number): Point => add(add(wall.a, scale(wall.dir, s)), scale(half, -1))
  const toRight = { x: -wall.dir.y, y: wall.dir.x }
  const toLeft = { x: wall.dir.y, y: -wall.dir.x }
  const backwards = scale(wall.dir, -1)

  const column = (outline: Polygon, left: readonly [Point, Point], right: readonly [Point, Point], low: number, high: number) => {
    if (high - low < 1e-6) return
    for (const [z0, z1] of layers(low, high)) {
      mesh.upright(left[0], left[1], z0, z1, toLeft, Surface.left)
      mesh.upright(right[0], right[1], z0, z1, toRight, Surface.right)
    }
    const isTop = high >= height - 1e-6
    mesh.level(outline, [], high, 'up', isTop ? Surface.top : Surface.reveal)
    mesh.level(outline, [], low, 'down', Surface.reveal)
  }

  const first = wall.span[0]
  const last = Math.max(first, wall.span[1])

  // The two ends, whose outline carries the mitre.
  const startOutline = [wall.left[0], leftAt(first), rightAt(first), wall.right[0], ...wall.startCap.slice(1).map((edge) => edge.from)]
  column(startOutline, [wall.left[0], leftAt(first)], [wall.right[0], rightAt(first)], 0, height)
  const endOutline = [leftAt(last), wall.left[1], ...wall.endCap.slice(1).map((edge) => edge.from), wall.right[1], rightAt(last)]
  column(endOutline, [leftAt(last), wall.left[1]], [rightAt(last), wall.right[1]], 0, height)
  for (const edge of [...wall.startCap, ...wall.endCap]) {
    if (!edge.isExposed) continue
    for (const [z0, z1] of layers(0, height)) mesh.upright(edge.from, edge.to, z0, z1, outward(edge.from, edge.to), Surface.left)
  }

  // The straight part, alternating solid columns with openings.
  const middle = (from: number, to: number, low: number, high: number) => {
    if (to - from < 1e-6) return
    const left = [leftAt(from), leftAt(to)] as const
    const right = [rightAt(from), rightAt(to)] as const
    column([left[0], left[1], right[1], right[0]], left, right, low, high)
  }
  let position = first
  for (const cut of cuts) {
    const head = Math.min(cut.head, height)
    const sill = Math.min(cut.sill, height)
    middle(position, cut.from, 0, height)
    middle(cut.from, cut.to, 0, sill)
    middle(cut.from, cut.to, head, height)
    for (const [z0, z1] of layers(sill, head)) {
      mesh.upright(leftAt(cut.from), rightAt(cut.from), z0, z1, wall.dir, Surface.reveal)
      mesh.upright(leftAt(cut.to), rightAt(cut.to), z0, z1, backwards, Surface.reveal)
    }
    position = cut.to
  }
  middle(position, last, 0, height)
  return mesh.build()
}
