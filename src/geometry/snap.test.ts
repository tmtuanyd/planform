import { describe, expect, it } from 'vitest'
import { snapPoint, type SnapContext } from './snap.ts'

const context: SnapContext = {
  corners: [{ x: 0, y: 0 }, { x: 4030, y: 0 }],
  walls: [[{ x: 0, y: 0 }, { x: 4030, y: 0 }]],
  anchor: null,
  grid: 100,
  tolerance: 60,
}

describe('snapPoint', () => {
  it('prefers a corner over everything else', () => {
    expect(snapPoint({ x: 4000, y: 30 }, context)).toMatchObject({ kind: 'corner', point: { x: 4030, y: 0 } })
  })
  it('lands on a wall at a round distance from its start', () => {
    expect(snapPoint({ x: 1234, y: 40 }, context)).toMatchObject({ kind: 'wall', point: { x: 1200, y: 0 } })
  })
  it('meets a wall square to the previous corner', () => {
    const result = snapPoint({ x: 1260, y: 20 }, { ...context, anchor: { x: 1234, y: 3000 } })
    expect(result.kind).toBe('wall')
    expect(result.point.x).toBeCloseTo(1234, 6)
  })
  it('locks to 15° steps and round lengths while drawing', () => {
    const result = snapPoint({ x: 1020, y: 5000 + 1010 }, { ...context, anchor: { x: 0, y: 5000 } })
    expect(result.kind).toBe('angle')
    expect(Math.hypot(result.point.x, result.point.y - 5000)).toBeCloseTo(1400, 6)
    expect(result.point.x).toBeCloseTo(result.point.y - 5000, 6)
  })
  it('lines up with another corner along the locked direction', () => {
    const result = snapPoint({ x: 4010, y: 3010 }, { ...context, anchor: { x: 1000, y: 3000 } })
    expect(result).toMatchObject({ kind: 'align', point: { x: 4030, y: 3000 } })
    expect(result.guides).toHaveLength(1)
  })
  it('falls back to the grid', () => {
    expect(snapPoint({ x: 2148, y: 1961 }, context)).toMatchObject({ kind: 'grid', point: { x: 2100, y: 2000 } })
  })
})
