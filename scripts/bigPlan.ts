import { entryOf, type ItemType } from '../src/catalogue/catalogue.ts'
import type { Point } from '../src/geometry/vec.ts'
import { applyCommand } from '../src/plan/commands.ts'
import { emptyPlan, type Plan } from '../src/plan/schema.ts'

const ROOM = 4000
const FURNITURE: ItemType[] = ['sofa', 'coffeeTable', 'armchair', 'bookcase']

/** A block of square rooms, each with a door and four pieces of furniture, for measuring. */
export function bigPlan(columns: number, rows: number): Plan {
  const at = (x: number, y: number): Point => ({ x: x * ROOM, y: y * ROOM })
  const segments: [Point, Point][] = []
  for (let y = 0; y <= rows; y++) segments.push([at(0, y), at(columns, y)])
  for (let x = 0; x <= columns; x++) segments.push([at(x, 0), at(x, rows)])
  let plan = applyCommand(emptyPlan('Large plan'), { type: 'addWalls', segments, thickness: 120, height: 2600 })
  for (const wall of Object.values(plan.walls)) {
    const [a, b] = [plan.nodes[wall.a], plan.nodes[wall.b]]
    if (a?.y !== b?.y) continue
    plan = applyCommand(plan, { type: 'addOpening', wallId: wall.id, offset: 1000, spec: { kind: 'door', style: 'hinged', hinge: 'start', swing: 'right', width: 900, height: 2100 } })
  }
  const items = { ...plan.items }
  let nextId = plan.nextId
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      FURNITURE.forEach((type, i) => {
        const { width, depth } = entryOf(type)
        const id = `i${nextId++}` as const
        items[id] = { id, type, width, depth, x: x * ROOM + 2000, y: y * ROOM + 700 + i * 850, rotation: 0, finish: entryOf(type).finish }
      })
    }
  }
  return { ...plan, items, nextId }
}
