import { describe, expect, it } from 'vitest'
import { graph } from './testKit.ts'

const m2 = (mm2: number) => mm2 / 1e6

describe('room detection', () => {
  it('measures the floor between the wall surfaces, not the centre lines', () => {
    const { rooms, shells } = graph([[0, 0], [4100, 0], [4100, 3100], [0, 3100]], [[0, 1], [1, 2], [2, 3], [3, 0]])
    expect(rooms).toHaveLength(1)
    expect(m2(rooms[0]?.area ?? 0)).toBeCloseTo(4 * 3, 6)
    expect(shells).toHaveLength(1)
  })

  it('uses the thickness of each wall', () => {
    const { rooms } = graph([[0, 0], [4000, 0], [4000, 3000], [0, 3000]], [[0, 1, 300], [1, 2, 100], [2, 3, 100], [3, 0, 200]])
    expect(m2(rooms[0]?.area ?? 0)).toBeCloseTo((4 - 0.1 - 0.05) * (3 - 0.15 - 0.05), 6)
  })

  it('splits a home at a shared partition', () => {
    const { rooms } = graph(
      [[0, 0], [2000, 0], [5000, 0], [5000, 3000], [2000, 3000], [0, 3000]],
      [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [1, 4]],
    )
    expect(rooms.map((room) => m2(room.area)).sort()).toEqual([expect.closeTo(1.9 * 2.9, 6), expect.closeTo(2.9 * 2.9, 6)])
  })

  it('finds no room while the outline is open', () => {
    expect(graph([[0, 0], [4000, 0], [4000, 3000], [0, 3000]], [[0, 1], [1, 2], [2, 3]]).rooms).toHaveLength(0)
  })

  it('subtracts a stub wall that ends inside the room', () => {
    const { rooms } = graph([[0, 0], [2000, 0], [4000, 0], [4000, 3000], [0, 3000], [2000, 1000]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [1, 5]])
    expect(m2(rooms[0]?.area ?? 0)).toBeCloseTo(3.9 * 2.9 - 0.1 * 0.95, 6)
  })

  it('treats a free-standing block of walls as a hole in the room around it', () => {
    const { rooms, shells } = graph(
      [[0, 0], [8000, 0], [8000, 8000], [0, 8000], [3000, 3000], [5000, 3000], [5000, 5000], [3000, 5000]],
      [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4]],
    )
    const areas = rooms.map((room) => m2(room.area)).sort((p, q) => p - q)
    expect(areas).toEqual([expect.closeTo(1.9 * 1.9, 6), expect.closeTo(7.9 * 7.9 - 2.1 * 2.1, 6)])
    expect(shells).toHaveLength(1)
  })

  it('puts the label of an L-shaped room inside the room', () => {
    const { rooms } = graph([[0, 0], [6000, 0], [6000, 1500], [1500, 1500], [1500, 6000], [0, 6000]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0]])
    const label = rooms[0]?.label
    expect(label && (label.x < 1450 || label.y < 1450)).toBe(true)
  })
})
