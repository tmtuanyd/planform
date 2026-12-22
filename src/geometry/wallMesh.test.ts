import { describe, expect, it } from 'vitest'
import { signedArea } from './polygon.ts'
import { graph } from './testKit.ts'
import { buildWallMesh, Surface, type MeshData, type WallVoid } from './wallMesh.ts'

/** Volume enclosed by the triangles (divergence theorem). It is only right for a closed mesh. */
function volume({ positions }: MeshData): number {
  let sum = 0
  const at = (i: number) => positions[i] ?? 0
  for (let i = 0; i < positions.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = Array.from({ length: 9 }, (_, k) => at(i + k)) as [number, number, number, number, number, number, number, number, number]
    sum += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)
  }
  return sum / 6
}

/** The sum of all triangle area vectors, which is zero for a closed mesh. */
function openness({ positions, normals }: MeshData): number {
  const total = [0, 0, 0]
  for (let i = 0; i < positions.length; i += 9) {
    const p = (k: number) => positions[i + k] ?? 0
    const u = [p(3) - p(0), p(4) - p(1), p(5) - p(2)] as const
    const v = [p(6) - p(0), p(7) - p(1), p(8) - p(2)] as const
    const area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2
    for (let k = 0; k < 3; k++) total[k] = (total[k] ?? 0) + area * (normals[i + k] ?? 0)
  }
  return Math.hypot(...total)
}

const voids: WallVoid[] = [
  { from: 500, to: 1400, sill: 0, head: 2100 },
  { from: 2000, to: 3200, sill: 900, head: 2100 },
]

describe('wall mesh', () => {
  const single = graph([[0, 0], [4000, 0]], [[0, 1, 200]]).footprints.get('w0')
  if (!single) throw new Error('no footprint')

  it('cuts real holes for doors and windows', () => {
    const mesh = buildWallMesh(single, 2600, voids)
    const expected = 0.2 * (4 * 2.6 - 0.9 * 2.1 - 1.2 * 1.2)
    expect(volume(mesh)).toBeCloseTo(expected, 6)
    expect(openness(mesh)).toBeCloseTo(0, 6)
  })

  it('can be cut low to look into the rooms', () => {
    const mesh = buildWallMesh(single, 1200, voids)
    expect(volume(mesh)).toBeCloseTo(0.2 * (4 * 1.2 - 0.9 * 1.2 - 1.2 * 0.3), 6)
    expect(openness(mesh)).toBeCloseTo(0, 6)
  })

  it('caps exactly the mitred outline of a joined wall', () => {
    const wall = graph([[0, 0], [4000, 0], [4000, 3000], [-2000, 2500]], [[0, 1, 200], [1, 2, 100], [0, 3, 150]]).footprints.get('w0')
    if (!wall) throw new Error('no footprint')
    const top = buildWallMesh(wall, 2600, voids)
    let area = 0
    for (let i = 0; i < top.positions.length; i += 9) {
      if (top.tags[i / 3] !== Surface.top) continue
      const p = (k: number) => (top.positions[i + k] ?? 0) * 1000
      area += Math.abs(signedArea([{ x: p(0), y: p(2) }, { x: p(3), y: p(5) }, { x: p(6), y: p(8) }]))
    }
    expect(area).toBeCloseTo(signedArea(wall.polygon), -1)
  })

  it('tags the two sides so each room can paint its own', () => {
    const mesh = buildWallMesh(single, 2600, [])
    const zOf = (tag: number) => [...mesh.tags].flatMap((t, i) => (t === tag ? [mesh.positions[i * 3 + 2]] : []))
    expect(new Set(zOf(Surface.right))).toEqual(new Set([Math.fround(0.1)]))
  })
})
