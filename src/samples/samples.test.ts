import { describe, expect, it } from 'vitest'
import { planSchema } from '../plan/schema.ts'
import { findConflicts } from '../plan/solids.ts'
import { SAMPLES } from './samples.ts'

describe.each(SAMPLES)('$label', ({ create }) => {
  const plan = create()
  it('is a valid plan', () => expect(planSchema.safeParse(plan).error).toBeUndefined())
  it('has every room named', () => expect(Object.values(plan.rooms).filter((room) => /^Room \d/.test(room.name))).toEqual([]))
  it('has no furniture in the way', () => {
    const named = findConflicts(plan).map((conflict) => [conflict.kind, ...conflict.items.map((id) => `${plan.items[id]?.type} at ${plan.items[id]?.x}, ${plan.items[id]?.y}`)].join(' '))
    expect(named).toEqual([])
  })
})
