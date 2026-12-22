import { describe, expect, it } from 'vitest'
import { applyCommand, type Command } from './commands.ts'
import type { Plan } from './schema.ts'
import { DOOR, draw, room, wallAt, WINDOW } from './testKit.ts'

const run = (plan: Plan, ...commands: Command[]) => commands.reduce(applyCommand, plan)
const roomsOf = (plan: Plan) => Object.values(plan.rooms)
const openingsOf = (plan: Plan) => Object.values(plan.openings)

describe('drawing walls', () => {
  it('shares corners and creates the room', () => {
    const plan = room()
    expect(Object.keys(plan.nodes)).toHaveLength(4)
    expect(Object.keys(plan.walls)).toHaveLength(4)
    expect(roomsOf(plan).map((r) => r.name)).toEqual(['Room 1'])
  })

  it('splits the walls that a partition touches', () => {
    const plan = draw(room(), [[2000, 0], [2000, 4000]])
    expect(Object.keys(plan.walls)).toHaveLength(7)
    expect(roomsOf(plan)).toHaveLength(2)
  })

  it('splits walls that cross', () => {
    const plan = draw(room(), [[-1000, 2000], [7000, 2000]])
    expect(Object.keys(plan.nodes)).toHaveLength(8)
    expect(roomsOf(plan)).toHaveLength(2)
  })

  it('does not double a wall drawn over an existing one', () => {
    const plan = draw(room(), [[1000, 0], [3000, 0]])
    expect(Object.keys(plan.walls)).toHaveLength(6)
    expect(roomsOf(plan)).toHaveLength(1)
  })

  it('makes the wall whole again when the partition is deleted', () => {
    const whole = run(room(), { type: 'addOpening', wallId: wallAt(room(), 3000, 0).id, offset: 5000, spec: WINDOW })
    const split = draw(whole, [[2000, 0], [2000, 4000]])
    const [window] = openingsOf(split)
    expect(window?.offset).toBe(3000)
    const joined = run(split, { type: 'remove', id: wallAt(split, 2000, 2000).id })
    expect(Object.keys(joined.walls)).toHaveLength(4)
    expect(openingsOf(joined).map((o) => o.offset)).toEqual([5000])
    expect(roomsOf(joined)).toHaveLength(1)
  })
})

describe('room records', () => {
  const named = () => {
    const plan = room()
    const [first] = roomsOf(plan)
    if (!first) throw new Error('no room')
    return run(plan, { type: 'updateRoom', id: first.id, change: { name: 'Kitchen', floor: 'tile' } })
  }

  it('keeps its name when a corner moves', () => {
    const plan = named()
    const corner = Object.values(plan.nodes).find((n) => n.x === 6000 && n.y === 4000)
    if (!corner) throw new Error('no corner')
    expect(roomsOf(run(plan, { type: 'moveCorners', moves: [{ id: corner.id, x: 9000, y: 6000 }] }))).toMatchObject([{ name: 'Kitchen', floor: 'tile' }])
  })

  it('gives the name to the larger part of a split room', () => {
    const plan = draw(named(), [[1500, 0], [1500, 4000]])
    const kitchen = roomsOf(plan).find((r) => r.name === 'Kitchen')
    expect(kitchen?.anchor.x).toBeGreaterThan(1500)
    expect(roomsOf(plan).map((r) => r.name).sort()).toEqual(['Kitchen', 'Room 1'])
  })
})

describe('moving walls', () => {
  it('moves a straight wall as one across a T-junction', () => {
    const plan = draw(room(), [[2000, 0], [2000, 4000]])
    const moved = run(plan, { type: 'dragWall', id: wallAt(plan, 1000, 0).id, delta: { x: 300, y: -500 } })
    expect(Object.values(moved.nodes).filter((n) => n.y === -500).map((n) => n.x).sort()).toEqual([0, 2000, 6000])
  })

  it('slides a partition along when a building corner moves', () => {
    const plan = draw(room(), [[3000, 0], [3000, 4000]])
    const corner = Object.values(plan.nodes).find((n) => n.x === 0 && n.y === 0)
    if (!corner) throw new Error('no corner')
    const moved = run(plan, { type: 'moveCorners', moves: [{ id: corner.id, x: 0, y: -1000 }] })
    expect(Object.values(moved.nodes).some((n) => n.x === 3000 && n.y === -500)).toBe(true)
  })

  it('sets an exact length and keeps a rectangle rectangular', () => {
    const plan = room()
    const wall = wallAt(plan, 3000, 0)
    const resized = run(plan, { type: 'resizeWall', id: wall.id, length: 5200, fixed: wall.a })
    expect(Object.values(resized.nodes).filter((n) => n.x === 5200)).toHaveLength(2)
  })
})

describe('openings', () => {
  it('keeps the distance to the end that did not move', () => {
    const wall = wallAt(room(), 3000, 0)
    const plan = run(room(), { type: 'addOpening', wallId: wall.id, offset: 5000, spec: DOOR })
    const start = plan.nodes[wall.a]
    if (!start) throw new Error('no corner')
    const moved = run(plan, { type: 'moveCorners', moves: [{ id: wall.a, x: start.x - 1000, y: start.y }] })
    expect(openingsOf(moved)[0]?.offset).toBe(6000)
  })

  it('refuses an opening that does not fit', () => {
    const plan = room()
    const id = wallAt(plan, 3000, 0).id
    expect(run(plan, { type: 'addOpening', wallId: id, offset: 3000, spec: { ...WINDOW, width: 5990 } })).toBe(plan)
  })

  it('moves to another wall', () => {
    const plan = run(room(), { type: 'addOpening', wallId: wallAt(room(), 3000, 0).id, offset: 3000, spec: DOOR })
    const [door] = openingsOf(plan)
    const target = wallAt(plan, 3000, 4000).id
    if (!door) throw new Error('no door')
    expect(openingsOf(run(plan, { type: 'moveOpening', id: door.id, wallId: target, offset: 1000 }))).toMatchObject([{ wallId: target, offset: 1000 }])
  })
})
