import { fitSlots } from '../geometry/openings.ts'
import type { DetectedRoom } from '../geometry/rooms.ts'
import { boundsOf, containsPoint, isWithin } from '../geometry/polygon.ts'
import { roundMm, roundPoint } from '../geometry/vec.ts'
import { planarise, type Draft } from './graphEdits.ts'
import type { Plan, Room, RoomId } from './schema.ts'
import { structureOf } from './structure.ts'

/**
 * Turns a structural draft into a valid plan. Every command that touches walls, corners or
 * openings ends here, so these rules hold for every plan the app can produce:
 * walls meet only at corners, openings fit inside their wall, and there is one room record for
 * each closed region.
 */
export function settle(plan: Plan, draft: Draft): Plan {
  planarise(draft)
  const structure = structureOf(draft)
  fitOpenings(draft, structure.footprints)
  const rooms = matchRooms(plan.rooms, structure.rooms, draft)
  return { ...plan, nodes: draft.nodes, walls: draft.walls, openings: draft.openings, rooms, nextId: draft.nextId }
}

function fitOpenings(draft: Draft, footprints: ReturnType<typeof structureOf>['footprints']): void {
  const byWall = Map.groupBy(Object.values(draft.openings), (opening) => opening.wallId)
  for (const [wallId, openings] of byWall) {
    const wall = draft.walls[wallId]
    const footprint = footprints.get(wallId)
    for (const { slot: opening, offset } of fitSlots(footprint?.span ?? [0, 0], openings)) {
      if (!wall || offset === null) {
        delete draft.openings[opening.id]
        continue
      }
      const settled = roundMm(offset)
      const isTooTall = opening.height > wall.height
      if (settled === opening.offset && !isTooTall) continue
      draft.openings[opening.id] = { ...opening, offset: settled, height: Math.min(opening.height, wall.height) }
    }
  }
}

/**
 * Gives each detected region its room record, so a name and floor survive edits. A room is
 * recognised by the corners it shares with its old self and by whether its old anchor point is
 * still inside. When a room is split, one part keeps the record and the other gets a new one.
 */
function matchRooms(previous: Plan['rooms'], detected: readonly DetectedRoom[], draft: Draft): Plan['rooms'] {
  const known = Object.values(previous)
  const candidates = detected.flatMap((region, index) => {
    const corners = new Set(region.nodes)
    const bounds = boundsOf(region.outline)
    return known.flatMap((room) => {
      let shared = 0
      for (const id of room.nodes) if (corners.has(id)) shared++
      const isAnchored =
        bounds !== null &&
        isWithin(bounds, room.anchor) &&
        containsPoint(region.outline, room.anchor) &&
        !region.holes.some((hole) => containsPoint(hole, room.anchor))
      if (shared < 2 && !isAnchored) return []
      const likeness = shared / new Set([...room.nodes, ...region.nodes]).size
      return [{ index, room, score: likeness + (isAnchored ? 0.5 : 0), area: region.area }]
    })
  })
  candidates.sort((p, q) => q.score - p.score || q.area - p.area)
  const matches = new Map<number, Room>()
  const claimed = new Set<RoomId>()
  for (const { index, room } of candidates) {
    if (matches.has(index) || claimed.has(room.id)) continue
    matches.set(index, room)
    claimed.add(room.id)
  }

  const names = new Set([...matches.values()].map((room) => room.name))
  const rooms: Plan['rooms'] = {}
  detected.forEach((region, index) => {
    const match = matches.get(index)
    const nodes = [...region.nodes]
    const anchor = roundPoint(region.label)
    if (match) {
      const isSame = match.anchor.x === anchor.x && match.anchor.y === anchor.y && match.nodes.join() === nodes.join()
      rooms[match.id] = isSame ? match : { ...match, nodes, anchor }
      return
    }
    const id: RoomId = `r${draft.nextId++}`
    const name = freeName(names)
    names.add(name)
    rooms[id] = { id, name, floor: 'oak', paint: 'white', nodes, anchor }
  })
  return rooms
}

function freeName(taken: ReadonlySet<string>): string {
  let number = 1
  while (taken.has(`Room ${number}`)) number++
  return `Room ${number}`
}
