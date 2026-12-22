import { describe, expect, it } from 'vitest'
import { applyCommand } from '../plan/commands.ts'
import { room, wallAt, WINDOW } from '../plan/testKit.ts'
import { dimensionChains, drawSheet, sheetScale } from './planSheet.ts'

describe('dimensioned sheet', () => {
  const plan = applyCommand(room(), { type: 'addOpening', wallId: wallAt(room(), 3000, 0).id, offset: 2000, spec: WINDOW })

  it('measures to the outside of the walls and to each opening', () => {
    const chains = Object.fromEntries(dimensionChains(plan).map((chain) => [chain.side, chain.stops]))
    expect(chains).toEqual({ top: [-50, 1400, 2600, 6050], bottom: [-50, 6050], left: [-50, 4050], right: [-50, 4050] })
  })

  it('chooses the largest scale that fits an A3 sheet', () => {
    expect(sheetScale({ minX: 0, minY: 0, maxX: 6100, maxY: 4100 })).toBe(20)
    expect(sheetScale({ minX: 0, minY: 0, maxX: 11_600, maxY: 10_000 })).toBe(50)
  })

  it('escapes names from project files', () => {
    const named = applyCommand(plan, { type: 'rename', name: '<script>alert(1)</script>' })
    const svg = drawSheet(named, 'metric')
    expect(svg).not.toContain('<script>')
    expect(svg).toContain('&lt;script&gt;')
  })
})
