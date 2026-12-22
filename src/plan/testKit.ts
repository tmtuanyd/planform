import type { Point } from '../geometry/vec.ts'
import { applyCommand, type OpeningSpec } from './commands.ts'
import { emptyPlan, type Plan, type Wall } from './schema.ts'

export const DOOR: OpeningSpec = { kind: 'door', style: 'hinged', hinge: 'start', swing: 'right', width: 900, height: 2100 }
export const WINDOW: OpeningSpec = { kind: 'window', width: 1200, height: 1300, sill: 900 }

export function draw(plan: Plan, points: [number, number][]): Plan {
  const segments = points.slice(1).map(([x, y], i): [Point, Point] => {
    const [px, py] = points[i] ?? [x, y]
    return [{ x: px, y: py }, { x, y }]
  })
  return applyCommand(plan, { type: 'addWalls', segments, thickness: 100, height: 2600 })
}

/** A 6 × 4 m room. */
export const room = (): Plan => draw(emptyPlan('Test'), [[0, 0], [6000, 0], [6000, 4000], [0, 4000], [0, 0]])

export function wallAt(plan: Plan, x: number, y: number): Wall {
  const found = Object.values(plan.walls).find((wall) => {
    const [a, b] = [plan.nodes[wall.a], plan.nodes[wall.b]]
    return a && b && Math.abs((a.x + b.x) / 2 - x) < 1 && Math.abs((a.y + b.y) / 2 - y) < 1
  })
  if (!found) throw new Error(`No wall has its middle at ${x}, ${y}`)
  return found
}
