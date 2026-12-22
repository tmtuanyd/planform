import { describe, expect, it } from 'vitest'
import { flushToWalls, placeAgainstWall } from './placement.ts'
import { graph } from './testKit.ts'

const { footprints } = graph([[0, 0], [4000, 0], [4000, 3000], [0, 3000]], [[0, 1], [1, 2], [2, 3], [3, 0]])
const walls = [...footprints.values()]
const box = (x: number, y: number, w: number, h: number) => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }]

describe('placing furniture', () => {
  it('turns its back to the nearest wall', () => {
    expect(placeAgainstWall({ x: 2000, y: 500 }, 600, walls, 300)).toEqual({ x: 2000, y: 350, rotation: 0 })
    expect(placeAgainstWall({ x: 3500, y: 1500 }, 600, walls, 300)).toEqual({ x: 3650, y: 1500, rotation: 90 })
    expect(placeAgainstWall({ x: 2000, y: 2500 }, 600, walls, 300)).toEqual({ x: 2000, y: 2650, rotation: 180 })
  })
  it('leaves a piece in the middle of a room alone', () => {
    expect(placeAgainstWall({ x: 2000, y: 1500 }, 600, walls, 300)).toBeNull()
  })
  it('closes small gaps on both walls of a corner', () => {
    expect(flushToWalls(box(80, 20, 900, 400), walls, 60)).toEqual({ x: -30, y: 30 })
  })
  it('does not move a piece that is clear of the walls', () => {
    expect(flushToWalls(box(1500, 1200, 900, 400), walls, 60)).toEqual({ x: 0, y: 0 })
  })
})
