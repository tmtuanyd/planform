import { describe, expect, it } from 'vitest'
import { graph } from '../geometry/testKit.ts'
import type { Opening } from '../plan/schema.ts'
import { cutBars, openingParts } from './openingParts.ts'

const wall = graph([[0, 0], [4000, 0]], [[0, 1, 100]]).footprints.get('w0')
if (!wall) throw new Error('no wall')
const place = { id: 'o1', wallId: 'w0', offset: 2000, width: 1000, height: 2100 } as const
const door: Opening = { ...place, kind: 'door', style: 'hinged', hinge: 'start', swing: 'right' }

describe('door and window parts', () => {
  it('opens a door leaf to the side it swings to', () => {
    const leafOf = (opening: Opening) => openingParts(wall, opening).find((bar) => bar.thickness === 40)
    expect(leafOf(door)?.centre.y).toBeGreaterThan(300)
    expect(leafOf({ ...door, swing: 'left' })?.centre.y).toBeLessThan(-300)
  })
  it('keeps a window between its sill and head', () => {
    const bars = openingParts(wall, { ...place, kind: 'window', sill: 900 })
    expect(Math.min(...bars.map((bar) => bar.low))).toBe(875)
    expect(Math.max(...bars.map((bar) => bar.high))).toBe(3000)
  })
  it('trims to the cutting height', () => {
    const bars = cutBars(openingParts(wall, door), 1200)
    expect(Math.max(...bars.map((bar) => bar.high))).toBe(1200)
  })
})
