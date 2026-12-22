import { add, direction, distance, dot, lineIntersection, projectOnLine, roundPoint, scale, sub, type Point } from '../geometry/vec.ts'
import { fullRun, otherEnd, straightRun, type Spoke } from '../geometry/wallGraph.ts'
import { endsOf } from './graphEdits.ts'
import type { NodeId, Plan, PlanNode, Wall } from './schema.ts'
import { structureOf } from './structure.ts'

export interface CornerMove extends Point {
  id: NodeId
}

/**
 * Moves corners and lets the connected walls follow. A partition that ends in the middle of a
 * longer wall slides along it, so moving a building corner does not put kinks in the wall.
 * Openings keep their distance from whichever end of their wall did not move.
 */
export function moveCorners(plan: Plan, moves: readonly CornerMove[]): Pick<Plan, 'nodes' | 'openings'> {
  const { spokes } = structureOf(plan)
  const target = new Map<NodeId, Point>(moves.filter((move) => plan.nodes[move.id]).map((move) => [move.id, roundPoint(move)]))
  const place = (node: PlanNode | Spoke['from']): Point => target.get(node.id) ?? node

  for (const { id } of moves) {
    for (const spoke of spokes.get(id) ?? []) {
      const run = straightRun(spokes, spoke)
      const last = run.nodes.at(-1)
      if (!last || run.nodes.length < 3) continue
      const from = place(spoke.from)
      const to = place(last)
      const oldLength = distance(spoke.from, last)
      for (const junction of run.nodes.slice(1, -1)) {
        if (target.has(junction.id)) continue
        const partition = spokes.get(junction.id)?.find((s) => !run.walls.includes(s.wall.id))
        const ratio = distance(spoke.from, junction) / oldLength
        const next = slideAlong(from, to, junction, partition) ?? add(from, scale(sub(to, from), ratio))
        target.set(junction.id, roundPoint(next))
      }
    }
  }

  const nodes = { ...plan.nodes }
  for (const [id, point] of target) {
    const node = plan.nodes[id]
    if (node && distance(node, point) > 0) nodes[id] = { id, x: point.x, y: point.y }
  }

  const openings = { ...plan.openings }
  for (const opening of Object.values(plan.openings)) {
    const wall = plan.walls[opening.wallId]
    if (!wall) continue
    const hasStartMoved = nodes[wall.a] !== plan.nodes[wall.a]
    const hasEndMoved = nodes[wall.b] !== plan.nodes[wall.b]
    if (!hasStartMoved || hasEndMoved) continue
    const growth = distance(...endsOf({ nodes }, wall)) - distance(...endsOf(plan, wall))
    openings[opening.id] = { ...opening, offset: Math.max(0, opening.offset + growth) }
  }
  return { nodes, openings }
}

/** Where a partition meets the moved wall if the partition keeps its own direction. */
function slideAlong(from: Point, to: Point, junction: Point, partition: Spoke | undefined): Point | null {
  const dir = direction(from, to)
  if (!dir || !partition) return null
  const point = lineIntersection(from, dir, junction, partition.dir)
  const projection = point ? projectOnLine(point, from, to) : null
  return projection && projection.along > 0 && projection.along < distance(from, to) ? point : null
}

export interface WallDrag {
  nodes: NodeId[]
  /** Unit direction the wall may move in, or null when it is free to go anywhere. */
  axis: Point | null
}

/** What moves when a wall is dragged: its whole straight line, square to itself. */
export function wallDrag(plan: Plan, wall: Wall): WallDrag {
  const { spokes } = structureOf(plan)
  const run = fullRun(spokes, wall)
  const isFreeStanding = run.nodes.every((id) => spokes.get(id)?.every((s) => run.walls.includes(s.wall.id)))
  if (isFreeStanding) return { nodes: run.nodes, axis: null }
  const dir = direction(...endsOf(plan, wall))
  return { nodes: run.nodes, axis: dir ? { x: -dir.y, y: dir.x } : null }
}

export function dragWallBy(plan: Plan, wall: Wall, delta: Point): CornerMove[] {
  const { nodes, axis } = wallDrag(plan, wall)
  const shift = axis ? scale(axis, dot(delta, axis)) : delta
  return nodes.flatMap((id) => {
    const node = plan.nodes[id]
    return node ? [{ id, ...add(node, shift) }] : []
  })
}

/**
 * Corner moves that give a wall an exact length while `fixed` stays put. Walls square to it at
 * the moving end travel with it, so a rectangular room stays rectangular.
 */
export function resizeWallMoves(plan: Plan, wall: Wall, length: number, fixed: NodeId): CornerMove[] {
  const { spokes } = structureOf(plan)
  const free = otherEnd(wall, fixed)
  const start = plan.nodes[fixed]
  const end = plan.nodes[free]
  const dir = start && end ? direction(start, end) : null
  if (!start || !end || !dir) return []
  const shift = sub(add(start, scale(dir, length)), end)
  const moving = new Set<NodeId>([free])
  for (const spoke of spokes.get(free) ?? []) {
    if (spoke.wall.id === wall.id || Math.abs(dot(spoke.dir, dir)) > 0.02) continue
    for (const id of fullRun(spokes, spoke.wall).nodes) moving.add(id)
  }
  return [...moving].flatMap((id) => {
    const node = plan.nodes[id]
    return node ? [{ id, ...add(node, shift) }] : []
  })
}
