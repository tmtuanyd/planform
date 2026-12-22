import type { Point } from './vec.ts'

/** Walls are the edges of a planar graph and corners are its nodes. */
export type NodeId = `n${number}`
export type WallId = `w${number}`

export interface GraphNode extends Point {
  readonly id: NodeId
}

export interface GraphWall {
  readonly id: WallId
  readonly a: NodeId
  readonly b: NodeId
  readonly thickness: number
}

export type NodeMap = Readonly<Record<NodeId, GraphNode>>
export type WallMap = Readonly<Record<WallId, GraphWall>>

/** One end of a wall, seen from the corner it meets. */
export interface Spoke {
  wall: GraphWall
  from: GraphNode
  to: GraphNode
  /** Unit direction leaving the corner. */
  dir: Point
  length: number
  angle: number
}

/** The spokes around each corner, sorted clockwise on screen. */
export type SpokeMap = ReadonlyMap<NodeId, readonly Spoke[]>

export function buildSpokes(nodes: NodeMap, walls: WallMap): SpokeMap {
  const spokes = new Map<NodeId, Spoke[]>()
  const attach = (wall: GraphWall, from: GraphNode, to: GraphNode) => {
    const length = Math.hypot(to.x - from.x, to.y - from.y)
    if (length === 0) return
    const dir = { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
    const spoke = { wall, from, to, dir, length, angle: Math.atan2(dir.y, dir.x) }
    const list = spokes.get(from.id)
    if (list) list.push(spoke)
    else spokes.set(from.id, [spoke])
  }
  for (const wall of Object.values(walls)) {
    const a = nodes[wall.a]
    const b = nodes[wall.b]
    if (!a || !b) continue
    attach(wall, a, b)
    attach(wall, b, a)
  }
  for (const list of spokes.values()) list.sort((p, q) => p.angle - q.angle)
  return spokes
}

export const otherEnd = (wall: GraphWall, node: NodeId): NodeId => (wall.a === node ? wall.b : wall.a)

const STRAIGHT_COSINE = Math.cos((0.5 * Math.PI) / 180)

/** The wall that carries on in a straight line past `node`, if there is one. */
function continuation(spokes: SpokeMap, node: NodeId, arriving: Point): Spoke | undefined {
  return spokes.get(node)?.find((s) => s.dir.x * arriving.x + s.dir.y * arriving.y > STRAIGHT_COSINE)
}

/** Corners met when leaving `start` along `spoke` for as long as the walls stay in one line. */
export function straightRun(spokes: SpokeMap, spoke: Spoke): { nodes: GraphNode[]; walls: WallId[] } {
  const nodes = [spoke.from, spoke.to]
  const walls: WallId[] = [spoke.wall.id]
  const visited = new Set<NodeId>([spoke.from.id, spoke.to.id])
  let current: Spoke | undefined = spoke
  while (current) {
    const next = continuation(spokes, current.to.id, current.dir)
    if (!next || visited.has(next.to.id)) break
    visited.add(next.to.id)
    nodes.push(next.to)
    walls.push(next.wall.id)
    current = next
  }
  return { nodes, walls }
}

/** The whole straight line of walls that `wallId` belongs to, across T-junctions. */
export function fullRun(spokes: SpokeMap, wall: GraphWall): { nodes: NodeId[]; walls: WallId[] } {
  const forward = spokes.get(wall.a)?.find((s) => s.wall.id === wall.id)
  const backward = spokes.get(wall.b)?.find((s) => s.wall.id === wall.id)
  if (!forward || !backward) return { nodes: [wall.a, wall.b], walls: [wall.id] }
  const ahead = straightRun(spokes, forward)
  const behind = straightRun(spokes, backward)
  return {
    nodes: [...new Set([...behind.nodes, ...ahead.nodes].map((n) => n.id))],
    walls: [...new Set([...behind.walls, ...ahead.walls])],
  }
}
