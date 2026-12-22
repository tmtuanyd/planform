import { buildCorners, buildFootprints, type CornerMap, type WallFootprint } from '../geometry/joins.ts'
import { detectRooms, type DetectedRooms } from '../geometry/rooms.ts'
import { buildSpokes, type SpokeMap } from '../geometry/wallGraph.ts'
import type { Plan, WallId } from './schema.ts'

/** Everything that follows from the corners and walls alone. */
export interface Structure extends DetectedRooms {
  spokes: SpokeMap
  corners: CornerMap
  footprints: ReadonlyMap<WallId, WallFootprint>
}

const cache = new WeakMap<Plan['walls'], { nodes: Plan['nodes']; structure: Structure }>()

/**
 * Derives the structure of a plan. Plans are immutable, so the result is remembered for as
 * long as its wall and corner tables live: moving a sofa never recomputes a wall.
 */
export function structureOf(plan: Pick<Plan, 'nodes' | 'walls'>): Structure {
  const known = cache.get(plan.walls)
  if (known && known.nodes === plan.nodes) return known.structure
  const spokes = buildSpokes(plan.nodes, plan.walls)
  const corners = buildCorners(spokes)
  const footprints = buildFootprints(plan.nodes, plan.walls, spokes, corners)
  const structure = { spokes, corners, footprints, ...detectRooms(spokes, corners) }
  cache.set(plan.walls, { nodes: plan.nodes, structure })
  return structure
}
