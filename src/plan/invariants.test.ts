import { describe, expect, it } from 'vitest'
import { signedArea } from '../geometry/polygon.ts'
import { distance, projectOnLine } from '../geometry/vec.ts'
import { ITEM_TYPES } from '../catalogue/catalogue.ts'
import type { Command } from './commands.ts'
import { execute, redo, startHistory, undo, type History } from './history.ts'
import { readProject, writeProject } from './projectFile.ts'
import { emptyPlan, planSchema, type Plan } from './schema.ts'
import { structureOf } from './structure.ts'
import { DOOR, WINDOW } from './testKit.ts'

/** A small seeded generator, so a failing run can be repeated from its seed. */
function randomSource(seed: number) {
  let state = seed
  const next = () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
  const pick = <T,>(list: readonly T[]): T | undefined => list[Math.floor(next() * list.length)]
  const coordinate = () => Math.round(next() * 80) * 100
  return { next, pick, point: () => ({ x: coordinate(), y: coordinate() }) }
}

function randomCommand(plan: Plan, random: ReturnType<typeof randomSource>): Command {
  const wall = random.pick(Object.values(plan.walls))
  const node = random.pick(Object.values(plan.nodes))
  const opening = random.pick(Object.values(plan.openings))
  const roll = random.next()
  if (!wall || !node || roll < 0.35) return { type: 'addWalls', segments: [[random.point(), random.point()]], thickness: 100 + Math.round(random.next() * 200), height: 2600 }
  if (roll < 0.5) return { type: 'moveCorners', moves: [{ id: node.id, ...random.point() }] }
  if (roll < 0.6) return { type: 'dragWall', id: wall.id, delta: { x: random.next() * 900 - 450, y: random.next() * 900 - 450 } }
  if (roll < 0.65) return { type: 'resizeWall', id: wall.id, length: 500 + random.next() * 5000, fixed: wall.a }
  if (roll < 0.8) return { type: 'addOpening', wallId: wall.id, offset: random.next() * 4000, spec: random.next() < 0.5 ? DOOR : WINDOW }
  if (roll < 0.85 && opening) return { type: 'moveOpening', id: opening.id, wallId: wall.id, offset: random.next() * 4000 }
  if (roll < 0.92) return { type: 'remove', id: opening && random.next() < 0.5 ? opening.id : wall.id }
  return { type: 'addItem', item: { type: random.pick(ITEM_TYPES) ?? 'sofa', ...random.point(), width: 900, depth: 600, rotation: random.next() * 359, finish: 'oak' } }
}

function expectSound(plan: Plan): void {
  expect(planSchema.safeParse(plan).error).toBeUndefined()
  const { footprints, rooms } = structureOf(plan)
  expect(Object.keys(plan.rooms)).toHaveLength(rooms.length)

  // Plain checks with one assertion: this visits every wall and corner pair after every step.
  const loose: string[] = []
  for (const wall of Object.values(plan.walls)) {
    const [a, b] = [plan.nodes[wall.a], plan.nodes[wall.b]]
    if (!a || !b) throw new Error('missing corner')
    for (const node of Object.values(plan.nodes)) {
      if (node.id === a.id || node.id === b.id) continue
      const projection = projectOnLine(node, a, b)
      if (projection && projection.away <= 0.5 && projection.along > 0 && projection.along < distance(a, b)) loose.push(`${node.id} on ${wall.id}`)
    }
  }
  expect(loose).toEqual([])

  const byWall = Map.groupBy(Object.values(plan.openings), (opening) => opening.wallId)
  for (const [wallId, openings] of byWall) {
    const span = footprints.get(wallId)?.span ?? [0, 0]
    let from = span[0]
    for (const opening of openings.sort((p, q) => p.offset - q.offset)) {
      expect(opening.offset - opening.width / 2).toBeGreaterThanOrEqual(from - 0.02)
      from = opening.offset + opening.width / 2
    }
    expect(from).toBeLessThanOrEqual(span[1] + 0.02)
  }
  for (const room of rooms) expect(room.area).toBeGreaterThan(0)
}

describe('any sequence of commands', () => {
  it.each(Array.from({ length: 40 }, (_, i) => i + 1))('leaves a sound plan and undoes completely (seed %i)', (seed) => {
    const random = randomSource(seed)
    const start = emptyPlan('Random')
    let history: History = startHistory(start)
    for (let step = 0; step < 25; step++) {
      history = execute(history, randomCommand(history.plan, random))
      expectSound(history.plan)
    }
    const end = history.plan
    const steps = history.past.length
    for (let i = 0; i < steps; i++) history = undo(history)
    expect(history.plan).toBe(start)
    for (let i = 0; i < steps; i++) history = redo(history)
    expect(history.plan).toBe(end)

    const read = readProject(writeProject(end))
    expect(read).toMatchObject({ ok: true })
    if (read.ok) expect(read.plan).toEqual(end)
  })

  it('covers the walls exactly once between the shells and the rooms', () => {
    let history = startHistory(emptyPlan('Grid'))
    for (let i = 0; i <= 3; i++) {
      history = execute(history, { type: 'addWalls', segments: [[{ x: 0, y: i * 3000 }, { x: 9000, y: i * 3000 }], [{ x: i * 3000, y: 0 }, { x: i * 3000, y: 9000 }]], thickness: 100, height: 2600 })
    }
    const { footprints, rooms, shells } = structureOf(history.plan)
    const walls = [...footprints.values()].reduce((sum, f) => sum + signedArea(f.polygon), 0)
    const floors = rooms.reduce((sum, r) => sum + r.area, 0)
    expect(rooms).toHaveLength(9)
    expect(walls + floors).toBeCloseTo(Math.abs(signedArea(shells[0] ?? [])), 2)
  })
})
