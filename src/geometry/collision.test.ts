import { describe, expect, it } from 'vitest'
import { makeBlocker, findClearSpot, walk } from './collision.ts'

const box = (x: number, y: number, w: number, h: number) => {
  const blocker = makeBlocker([{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }])
  if (!blocker) throw new Error('empty box')
  return blocker
}
const wall = box(0, 0, 4000, 100)

describe('walking', () => {
  it('stops at a wall', () => {
    expect(walk({ x: 2000, y: 1000 }, { x: 0, y: -900 }, 250, [wall]).y).toBeCloseTo(350, 1)
  })
  it('does not tunnel through a wall in one long step', () => {
    expect(walk({ x: 2000, y: 1000 }, { x: 0, y: -5000 }, 250, [wall]).y).toBeCloseTo(350, 1)
  })
  it('slides along a wall instead of sticking to it', () => {
    const end = walk({ x: 1000, y: 360 }, { x: 800, y: -800 }, 250, [wall])
    expect(end.x).toBeCloseTo(1800, 0)
    expect(end.y).toBeCloseTo(350, 1)
  })
  it('passes through a doorway wider than the walker', () => {
    const sides = [box(0, 0, 1600, 100), box(2400, 0, 1600, 100)]
    expect(walk({ x: 2000, y: 1000 }, { x: 0, y: -2000 }, 250, sides).y).toBeCloseTo(-1000, 1)
  })
  it('does not squeeze through a gap narrower than the walker', () => {
    const sides = [box(0, 0, 1900, 100), box(2200, 0, 1800, 100)]
    expect(walk({ x: 2050, y: 1000 }, { x: 0, y: -2000 }, 250, sides).y).toBeGreaterThan(200)
  })
  it('finds a free place next to a solid', () => {
    const free = findClearSpot({ x: 2000, y: 60 }, 250, [wall])
    expect(free && (free.y >= 349 || free.y <= -249)).toBe(true)
  })
})
