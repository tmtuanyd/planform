import { BufferAttribute, BufferGeometry, Color } from 'three'
import { PAINTS } from '../catalogue/surfaces.ts'
import type { Polygon } from '../geometry/polygon.ts'
import { buildWallMesh, MeshBuilder, Surface, type MeshData, type WallVoid } from '../geometry/wallMesh.ts'
import type { Opening, Plan, WallId } from '../plan/schema.ts'
import { roomRegions, structureOf } from '../plan/structure.ts'

const EXTERIOR = '#efece4'
const REVEAL = '#f7f5f0'

const linear = (hex: string): readonly [number, number, number] => {
  const color = new Color(hex)
  return [color.r, color.g, color.b]
}

/** Which vertices of the merged wall geometry belong to which wall, in ascending order. */
export type WallRanges = readonly { wallId: WallId; start: number; end: number }[]

export interface WallsGeometry {
  geometry: BufferGeometry
  ranges: WallRanges
}

function voidsOf(openings: readonly Opening[]): WallVoid[] {
  return openings.map((opening) => {
    const sill = opening.kind === 'window' ? opening.sill : 0
    return { from: opening.offset - opening.width / 2, to: opening.offset + opening.width / 2, sill, head: sill + opening.height }
  })
}

/**
 * Builds the walls of a plan as one geometry, so a home of any size is one draw call. Each
 * wall's triangles are kept between calls and only rebuilt when something about that wall
 * changed: during a drag that is the moved wall and its neighbours, not the whole plan.
 */
export class WallMesher {
  private known = new Map<WallId, { key: string; mesh: MeshData }>()

  /** How many walls the last build had to make again. The benchmark and tests read it. */
  rebuilt = 0

  build(plan: Plan, cutHeight: number, topHex: string): WallsGeometry {
    const { footprints } = structureOf(plan)
    const openingsByWall = Map.groupBy(Object.values(plan.openings), (opening) => opening.wallId)
    const next: typeof this.known = new Map()
    this.rebuilt = 0
    let vertices = 0
    for (const [wallId, footprint] of footprints) {
      const height = Math.min(plan.walls[wallId]?.height ?? 0, cutHeight)
      const voids = voidsOf(openingsByWall.get(wallId) ?? []).filter((v) => v.sill < height)
      const key = JSON.stringify([footprint.polygon, footprint.span, height, voids])
      const known = this.known.get(wallId)
      const mesh = known?.key === key ? known.mesh : buildWallMesh(footprint, height, voids)
      if (mesh !== known?.mesh) this.rebuilt++
      next.set(wallId, { key, mesh })
      vertices += mesh.tags.length
    }
    this.known = next
    return this.merge(plan, vertices, topHex)
  }

  private merge(plan: Plan, vertices: number, topHex: string): WallsGeometry {
    const paint = new Map<string, readonly [number, number, number]>()
    for (const { room, region } of roomRegions(plan)) {
      const color = linear(PAINTS[room.paint].hex)
      for (const { wallId, side } of region.sides) paint.set(`${wallId} ${side}`, color)
    }
    const exterior = linear(EXTERIOR)
    const reveal = linear(REVEAL)
    const top = linear(topHex)
    const positions = new Float32Array(vertices * 3)
    const normals = new Float32Array(vertices * 3)
    const colors = new Float32Array(vertices * 3)
    const ranges: { wallId: WallId; start: number; end: number }[] = []
    let start = 0
    for (const [wallId, { mesh }] of this.known) {
      positions.set(mesh.positions, start * 3)
      normals.set(mesh.normals, start * 3)
      const bySurface = {
        [Surface.left]: paint.get(`${wallId} left`) ?? exterior,
        [Surface.right]: paint.get(`${wallId} right`) ?? exterior,
        [Surface.top]: top,
        [Surface.reveal]: reveal,
      }
      mesh.tags.forEach((tag, i) => colors.set(bySurface[tag as keyof typeof bySurface], (start + i) * 3))
      ranges.push({ wallId, start, end: start + mesh.tags.length })
      start += mesh.tags.length
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(positions, 3))
    geometry.setAttribute('normal', new BufferAttribute(normals, 3))
    geometry.setAttribute('color', new BufferAttribute(colors, 3))
    return { geometry, ranges }
  }
}

/** The wall that owns a triangle, by binary search over the merged ranges. */
export function wallAtFace(ranges: WallRanges, faceIndex: number): WallId | null {
  const vertex = faceIndex * 3
  let low = 0
  let high = ranges.length - 1
  while (low <= high) {
    const middle = (low + high) >> 1
    const range = ranges[middle]
    if (!range) return null
    if (vertex < range.start) high = middle - 1
    else if (vertex >= range.end) low = middle + 1
    else return range.wallId
  }
  return null
}

function toGeometry({ positions, normals }: MeshData): BufferGeometry {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new BufferAttribute(normals, 3))
  return geometry
}

/** A flat polygon with texture coordinates in repeats of `textureMetres`. */
export function flatGeometry(outline: Polygon, holes: readonly Polygon[], z: number, facing: 'up' | 'down', textureMetres: number): BufferGeometry {
  const builder = new MeshBuilder()
  builder.level(outline, holes, z, facing, Surface.top)
  const mesh = builder.build()
  const uv = new Float32Array((mesh.positions.length / 3) * 2)
  for (let i = 0; i < uv.length / 2; i++) {
    uv[i * 2] = (mesh.positions[i * 3] ?? 0) / textureMetres
    uv[i * 2 + 1] = -(mesh.positions[i * 3 + 2] ?? 0) / textureMetres
  }
  const geometry = toGeometry(mesh)
  geometry.setAttribute('uv', new BufferAttribute(uv, 2))
  return geometry
}

/** The slab a home stands on: the outer outline of its walls, a little below floor level. */
export function slabGeometry(shell: Polygon, thickness: number): BufferGeometry {
  // Shells are traced from outside, so they run the other way round.
  const outline = [...shell].reverse()
  const builder = new MeshBuilder()
  builder.level(outline, [], -8, 'up', Surface.top)
  builder.level(outline, [], -8 - thickness, 'down', Surface.top)
  outline.forEach((from, i) => {
    const to = outline[(i + 1) % outline.length] ?? from
    const size = Math.hypot(to.x - from.x, to.y - from.y) || 1
    builder.upright(from, to, -8 - thickness, -8, { x: (to.y - from.y) / size, y: (from.x - to.x) / size }, Surface.top)
  })
  return toGeometry(builder.build())
}
