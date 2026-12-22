import { describe, expect, it } from 'vitest'
import { signedArea } from './polygon.ts'
import { graph } from './testKit.ts'

const totalArea = (g: ReturnType<typeof graph>) => [...g.footprints.values()].reduce((sum, f) => sum + signedArea(f.polygon), 0)

describe('wall joins', () => {
  it('mitres a square corner', () => {
    const { footprints } = graph([[0, 0], [3000, 0], [3000, 2000]], [[0, 1, 200], [1, 2, 200]])
    const first = footprints.get('w0')
    expect(first?.left[1]).toEqual({ x: 3100, y: -100 })
    expect(first?.right[1]).toEqual({ x: 2900, y: 100 })
    expect(first?.span).toEqual([0, 2900])
  })

  it('covers a closed outline exactly once, whatever the thickness of each wall', () => {
    const g = graph([[0, 0], [5000, 0], [5000, 4000], [0, 4000]], [[0, 1, 300], [1, 2, 100], [2, 3, 200], [3, 0, 100]])
    const outer = Math.abs(signedArea(g.shells[0] ?? []))
    expect(totalArea(g)).toBeCloseTo(outer - (g.rooms[0]?.area ?? 0), 3)
  })

  it.each([20, 35, 60, 90, 120, 150, 179, 180])('covers two walls at %i° exactly once', (degrees) => {
    const angle = (degrees * Math.PI) / 180
    const g = graph([[0, 0], [4000, 0], [4000 * Math.cos(angle), 4000 * Math.sin(angle)]], [[0, 1, 200], [0, 2, 120]])
    expect(totalArea(g)).toBeCloseTo(Math.abs(signedArea(g.shells[0] ?? [])), 3)
  })

  it('cuts off the spike outside a very sharp corner', () => {
    const { shells } = graph([[0, 0], [4000, 0], [3900, 600]], [[0, 1, 200], [0, 2, 200]])
    expect(Math.min(...(shells[0] ?? []).map((p) => p.x))).toBeGreaterThan(-150)
  })

  it('joins a T-junction without covering the through wall', () => {
    const { footprints } = graph([[0, 0], [2000, 0], [4000, 0], [2000, 3000]], [[0, 1, 200], [1, 2, 200], [1, 3, 100]])
    expect(footprints.get('w2')?.span[0]).toBeCloseTo(100, 6)
    expect(footprints.get('w0')?.span[1]).toBeCloseTo(1950, 6)
  })
})
