import { fitSlots } from '../geometry/openings.ts'
import type { DetectedRoom } from '../geometry/rooms.ts'
import { containsPoint } from '../geometry/polygon.ts'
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
  const candidates = detected.flatMap((region, index) =>
    Object.values(previous).flatMap((room) => {
      const shared = room.nodes.filter((id) => region.nodes.includes(id)).length
      const isAnchored = containsPoint(region.outline, room.anchor) && !region.holes.some((hole) => containsPoint(hole, room.anchor))
      if (shared < 2 && !isAnchored) return []
      const likeness = shared / new Set([...room.nodes, ...region.nodes]).size
      return [{ index, room, score: likeness + (isAnchored ? 0.5 : 0), area: region.area }]
    }),
  )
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
    const known = matches.get(index)
    const nodes = [...region.nodes]
    const anchor = roundPoint(region.label)
    if (known) {
      const isSame = known.anchor.x === anchor.x && known.anchor.y === anchor.y && known.nodes.join() === nodes.join()
      rooms[known.id] = isSame ? known : { ...known, nodes, anchor }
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
