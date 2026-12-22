import { describe, expect, it } from 'vitest'
import { fitSlots, nearestFreeOffset } from './openings.ts'

describe('openings along a wall', () => {
  it('keeps a free position', () => expect(nearestFreeOffset([0, 4000], [], 900, 1500)).toBe(1500))
  it('stays clear of the corner', () => expect(nearestFreeOffset([100, 4000], [], 900, 0)).toBe(600))
  it('moves to the nearer side of a neighbour', () => {
    expect(nearestFreeOffset([0, 4000], [{ offset: 2000, width: 1000 }], 800, 2100)).toBe(2950)
  })
  it('reports when nothing fits', () => {
    expect(nearestFreeOffset([0, 1000], [{ offset: 500, width: 600 }], 400, 500)).toBeNull()
  })
  it('shifts openings on a shortened wall and gives up only on those with no space', () => {
    const placed = fitSlots([0, 2000], [{ offset: 1500, width: 900 }, { offset: 1900, width: 800 }, { offset: 1950, width: 500 }])
    expect(placed.map((p) => p.offset)).toEqual([1500, 600, null])
  })
})
