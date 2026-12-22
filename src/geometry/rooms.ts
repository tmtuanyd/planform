import type { Corner, CornerMap } from './joins.ts'
import { containsPoint, labelPoint, signedArea, type Polygon } from './polygon.ts'
import type { Point } from './vec.ts'
import type { NodeId, Spoke, SpokeMap, WallId } from './wallGraph.ts'

export type WallSide = 'left' | 'right'

/** A closed region between walls, or the outside of a group of connected walls. */
interface Face {
  nodes: NodeId[]
  sides: { wallId: WallId; side: WallSide }[]
  /** Along the wall centre lines. Positive for enclosed faces, zero or negative for the outside. */
  centreArea: number
  /** Along the wall surfaces. */
  outline: Point[]
}

export interface DetectedRoom {
  /** Corners in order around the room. */
  nodes: readonly NodeId[]
  sides: readonly { wallId: WallId; side: WallSide }[]
  /** The floor outline: the inner surfaces of the walls. */
  outline: Polygon
  /** Free-standing wall groups inside the room, which take up floor. */
  holes: readonly Polygon[]
  /** Net floor area in mm². */
  area: number
  label: Point
}

export interface DetectedRooms {
  rooms: DetectedRoom[]
  /** The outer outline of each separate group of walls. */
  shells: Polygon[]
}

const MIN_ROOM_AREA = 10_000 // 0.01 m²: anything smaller is a gap left between walls.

/**
 * Finds rooms by walking every wall side once. Keeping the region on the right hand and always
 * taking the sharpest right turn traces each face of the planar graph exactly once.
 */
function traceFaces(spokes: SpokeMap, corners: CornerMap): Face[] {
  const faces: Face[] = []
  const visited = new Set<Spoke>()
  for (const list of spokes.values()) {
    for (const start of list) {
      if (visited.has(start)) continue
      const face: Face = { nodes: [], sides: [], centreArea: 0, outline: [] }
      const centreLine: Point[] = []
      let current: Spoke | undefined = start
      while (current && !visited.has(current)) {
        visited.add(current)
        face.nodes.push(current.from.id)
        face.sides.push({ wallId: current.wall.id, side: current.wall.a === current.from.id ? 'right' : 'left' })
        centreLine.push(current.from)
        const next = turnRight(spokes, corners, current)
        if (!next) break
        face.outline.push(...[...next.corner].reverse())
        current = next.spoke
      }
      face.centreArea = signedArea(centreLine)
      faces.push(face)
    }
  }
  return faces
}

function turnRight(spokes: SpokeMap, corners: CornerMap, arriving: Spoke): { spoke: Spoke; corner: Corner } | null {
  const around = spokes.get(arriving.to.id) ?? []
  const back = around.findIndex((s) => s.wall.id === arriving.wall.id)
  const index = (back - 1 + around.length) % around.length
  const spoke = around[index]
  const corner = corners.get(arriving.to.id)?.[index]
  return spoke && corner ? { spoke, corner } : null
}

export function detectRooms(spokes: SpokeMap, corners: CornerMap): DetectedRooms {
  const faces = traceFaces(spokes, corners)
  const enclosed = faces.filter((face) => face.centreArea > MIN_ROOM_AREA)
  const outer = faces.filter((face) => face.centreArea <= 0)

  const holesOf = new Map<Face, Polygon[]>()
  const shells: Polygon[] = []
  for (const shell of outer) {
    const probe = shell.outline[0]
    const members = new Set(shell.nodes)
    // The smallest enclosing room owns the group; larger ones contain that room instead.
    const owner = probe
      ? enclosed
          .filter((face) => !face.nodes.some((id) => members.has(id)) && containsPoint(face.outline, probe))
          .sort((p, q) => p.centreArea - q.centreArea)[0]
      : undefined
    if (owner) holesOf.set(owner, [...(holesOf.get(owner) ?? []), shell.outline])
    else shells.push(shell.outline)
  }

  const rooms: DetectedRoom[] = []
  for (const face of enclosed) {
    const holes = holesOf.get(face) ?? []
    const area = signedArea(face.outline) - holes.reduce((sum, hole) => sum + Math.abs(signedArea(hole)), 0)
    if (area <= MIN_ROOM_AREA) continue
    rooms.push({ nodes: face.nodes, sides: face.sides, outline: face.outline, holes, area, label: labelPoint(face.outline, holes) })
  }
  return { rooms, shells }
}
