import { describe, expect, it } from 'vitest'
import { walkBlockers } from '../plan/solids.ts'
import { SAMPLES } from '../samples/samples.ts'
import { startWalk } from './walkState.ts'

const still = { forward: 0, sideways: 0, turn: 0, isRunning: false }

describe('walking through a sample home', () => {
  const plan = SAMPLES[0].create()
  const blockers = walkBlockers(plan)

  it('starts in the living room with room to move', () => {
    const walker = startWalk(plan, blockers)
    const start = walker.position
    walker.advance(0.1, { ...still, forward: 1 })
    expect(Math.hypot(walker.position.x - start.x, walker.position.y - start.y)).toBeCloseTo(190, 0)
  })

  it('goes through an open doorway and stops at the front wall', () => {
    const walker = startWalk(plan, blockers)
    walker.position = { x: 4700, y: 4050 }
    walker.heading = Math.PI / 2
    for (let i = 0; i < 100; i++) walker.advance(0.1, { ...still, forward: 1 })
    // Through the opening at x = 5500, along the hall and out of the front door at x = 11400.
    expect(walker.position.x).toBeGreaterThan(11_400)
    walker.position = { x: 10_700, y: 4050 }
    walker.heading = 0
    for (let i = 0; i < 20; i++) walker.advance(0.1, { ...still, forward: 1 })
    expect(walker.position.y).toBeCloseTo(3450 + 230, 0)
  })
})
