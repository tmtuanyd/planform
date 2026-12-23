import { describe, expect, it } from 'vitest'
import { crossesBox, placeLabel, type Obstacle } from './labelFit.ts'

const square = (x: number, y: number, size: number) => [
  { x, y },
  { x: x + size, y },
  { x: x + size, y: y + size },
  { x, y: y + size },
]
const room = square(0, 0, 4000)
const middle = { x: 2000, y: 2000 }
const obstacle = (minX: number, minY: number, maxX: number, maxY: number): Obstacle => ({ minX, minY, maxX, maxY, weight: 1 })

describe('placeLabel', () => {
  it('keeps the preferred point in an empty room', () => {
    expect(placeLabel([room], middle, 1000, 400, [])).toEqual({ at: middle, cost: 0 })
  })
  it('moves off furniture to the nearest clear spot', () => {
    const bed = obstacle(1000, 1500, 3000, 2500)
    const at = placeLabel([room], middle, 1000, 400, [bed])?.at
    expect(at?.x).toBeCloseTo(2000)
    expect(Math.abs((at?.y ?? 0) - 2000)).toBeGreaterThanOrEqual(700)
    expect(Math.abs((at?.y ?? 0) - 2000)).toBeLessThan(900)
  })
  it('covers what matters least when the room is full', () => {
    const rug = { ...obstacle(0, 0, 4000, 1000), weight: 0.2 }
    const at = placeLabel([room], middle, 1000, 400, [obstacle(0, 1000, 4000, 4000), rug])?.at
    expect(at?.y).toBeLessThanOrEqual(800)
  })
  it('stays inside an L-shaped room and off its island', () => {
    const outline = [
      { x: 0, y: 0 },
      { x: 4000, y: 0 },
      { x: 4000, y: 1000 },
      { x: 1000, y: 1000 },
      { x: 1000, y: 4000 },
      { x: 0, y: 4000 },
    ]
    expect(placeLabel([outline], middle, 1200, 400, [])?.at.y).toBeLessThanOrEqual(800)
    const spot = placeLabel([room, square(1500, 1500, 1000)], middle, 800, 400, [])
    expect(Math.max(Math.abs((spot?.at.x ?? 0) - 2000) - 900, Math.abs((spot?.at.y ?? 0) - 2000) - 700)).toBeGreaterThanOrEqual(-1)
  })
  it('gives up when the text cannot fit', () => {
    expect(placeLabel([room], middle, 4200, 400, [])).toBeNull()
  })
})

describe('crossesBox', () => {
  const box = { minX: 0, minY: 0, maxX: 10, maxY: 10 }
  it('sees segments through and inside the box, not those along its side', () => {
    expect(crossesBox([{ x: -5, y: 5 }, { x: 15, y: 6 }], box)).toBe(true)
    expect(crossesBox([{ x: 2, y: 2 }, { x: 3, y: 3 }], box)).toBe(true)
    expect(crossesBox([{ x: 0, y: -5 }, { x: 0, y: 15 }], box)).toBe(false)
    expect(crossesBox([{ x: -5, y: 8 }, { x: 5, y: 20 }], box)).toBe(false)
  })
})
