import { buildCorners, buildFootprints } from './joins.ts'
import { detectRooms } from './rooms.ts'
import type { Point } from './vec.ts'
import { buildSpokes, type GraphNode, type GraphWall, type NodeId, type WallId } from './wallGraph.ts'

/** Builds a graph from corner coordinates and corner index pairs, for tests. */
export function graph(points: [number, number][], edges: [number, number, thickness?: number][]) {
  const nodes: Record<NodeId, GraphNode> = {}
  points.forEach(([x, y], i) => {
    nodes[`n${i}`] = { id: `n${i}`, x, y }
  })
  const walls: Record<WallId, GraphWall> = {}
  edges.forEach(([a, b, thickness = 100], i) => {
    walls[`w${i}`] = { id: `w${i}`, a: `n${a}`, b: `n${b}`, thickness }
  })
  const spokes = buildSpokes(nodes, walls)
  const corners = buildCorners(spokes)
  return { nodes, walls, spokes, corners, footprints: buildFootprints(nodes, walls, spokes, corners), ...detectRooms(spokes, corners) }
}

export const square = (size: number): Point[] => [
  { x: 0, y: 0 },
  { x: size, y: 0 },
  { x: size, y: size },
  { x: 0, y: size },
]
