import { describe, expect, it } from 'vitest'
import { applyCommand } from '../plan/commands.ts'
import { SAMPLES } from '../samples/samples.ts'
import { wallAtFace, WallMesher } from './planGeometry.ts'

describe('merged wall geometry', () => {
  const plan = SAMPLES[0].create()

  it('finds the wall behind any triangle', () => {
    const { geometry, ranges } = new WallMesher().build(plan, 2600, '#000000')
    expect(ranges).toHaveLength(Object.keys(plan.walls).length)
    for (const range of ranges) {
      expect(wallAtFace(ranges, range.start / 3)).toBe(range.wallId)
      expect(wallAtFace(ranges, range.end / 3 - 1)).toBe(range.wallId)
    }
    expect(wallAtFace(ranges, geometry.getAttribute('position').count / 3)).toBeNull()
  })

  it('rebuilds only the walls that an edit reaches', () => {
    const mesher = new WallMesher()
    mesher.build(plan, 2600, '#000000')
    expect(mesher.rebuilt).toBe(Object.keys(plan.walls).length)

    const item = Object.values(plan.items)[0]
    if (!item) throw new Error('no furniture')
    mesher.build(applyCommand(plan, { type: 'updateItem', id: item.id, change: { x: 0 } }), 2600, '#000000')
    expect(mesher.rebuilt).toBe(0)

    const door = Object.values(plan.openings)[0]
    if (!door) throw new Error('no door')
    mesher.build(applyCommand(plan, { type: 'updateOpening', id: door.id, change: { height: 2000 } }), 2600, '#000000')
    expect(mesher.rebuilt).toBe(1)
  })
})
