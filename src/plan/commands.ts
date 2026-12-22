import { entryOf, type ItemType } from '../catalogue/catalogue.ts'
import { nearestFreeOffset } from '../geometry/openings.ts'
import { roundMm, type Point } from '../geometry/vec.ts'
import { addNode, addWall, dissolveStraightCorner, draftOf, removeWall } from './graphEdits.ts'
import { dragWallBy, moveCorners, resizeWallMoves, type CornerMove } from './moves.ts'
import type { Door, Item, ItemId, NodeId, Opening, OpeningId, Plan, Room, RoomId, Wall, WallId, Window } from './schema.ts'
import { settle } from './settle.ts'
import { structureOf } from './structure.ts'

/** A door or window that has no wall yet. */
export type OpeningSpec = Omit<Door, 'id' | 'wallId' | 'offset'> | Omit<Window, 'id' | 'wallId' | 'offset'>

/**
 * Every change to a plan, as plain data. A command says what the user meant; `applyCommand`
 * works out the consequences. Nothing else in the app creates a changed plan.
 */
export type Command =
  | { type: 'addWalls'; segments: (readonly [Point, Point])[]; thickness: number; height: number }
  | { type: 'moveCorners'; moves: CornerMove[] }
  | { type: 'dragWall'; id: WallId; delta: Point }
  | { type: 'resizeWall'; id: WallId; length: number; fixed: NodeId }
  | { type: 'updateWalls'; ids: WallId[]; change: Partial<Pick<Wall, 'thickness' | 'height'>> }
  | { type: 'addOpening'; wallId: WallId; offset: number; spec: OpeningSpec }
  | { type: 'moveOpening'; id: OpeningId; wallId: WallId; offset: number }
  | { type: 'updateOpening'; id: OpeningId; change: Partial<Pick<Door, 'width' | 'height' | 'style' | 'hinge' | 'swing'>> & Partial<Pick<Window, 'sill'>> }
  | { type: 'updateRoom'; id: RoomId; change: Partial<Pick<Room, 'name' | 'floor' | 'paint'>> }
  | { type: 'addItem'; item: Omit<Item, 'id'> }
  | { type: 'updateItem'; id: ItemId; change: Partial<Omit<Item, 'id' | 'type'>> }
  | { type: 'remove'; id: WallId | OpeningId | ItemId }
  | { type: 'rename'; name: string }
  | { type: 'replace'; plan: Plan }

/** Returns the new plan, or the same object when the command changes nothing. */
export function applyCommand(plan: Plan, command: Command): Plan {
  switch (command.type) {
    case 'addWalls': {
      const draft = draftOf(plan)
      for (const [from, to] of command.segments) addWall(draft, addNode(draft, from).id, addNode(draft, to).id, command)
      return settle(plan, draft)
    }
    case 'moveCorners':
      return settle(plan, { ...draftOf(plan), ...moveCorners(plan, command.moves) })
    case 'dragWall': {
      const wall = plan.walls[command.id]
      if (!wall) return plan
      return settle(plan, { ...draftOf(plan), ...moveCorners(plan, dragWallBy(plan, wall, command.delta)) })
    }
    case 'resizeWall': {
      const wall = plan.walls[command.id]
      if (!wall) return plan
      return settle(plan, { ...draftOf(plan), ...moveCorners(plan, resizeWallMoves(plan, wall, command.length, command.fixed)) })
    }
    case 'updateWalls': {
      const draft = draftOf(plan)
      for (const id of command.ids) {
        const wall = draft.walls[id]
        if (wall) draft.walls[id] = { ...wall, ...command.change }
      }
      return settle(plan, draft)
    }
    case 'addOpening': {
      const id: OpeningId = `o${plan.nextId}`
      const offset = freeOffset(plan, command.wallId, command.spec.width, command.offset, null)
      if (offset === null) return plan
      const draft = draftOf(plan)
      draft.nextId++
      draft.openings[id] = { ...command.spec, id, wallId: command.wallId, offset }
      return settle(plan, draft)
    }
    case 'moveOpening': {
      const opening = plan.openings[command.id]
      if (!opening) return plan
      const offset = freeOffset(plan, command.wallId, opening.width, command.offset, opening.id)
      if (offset === null) return plan
      const draft = draftOf(plan)
      draft.openings[opening.id] = { ...opening, wallId: command.wallId, offset }
      return settle(plan, draft)
    }
    case 'updateOpening': {
      const opening = plan.openings[command.id]
      if (!opening) return plan
      const updated = withOpeningChange(opening, command.change)
      // Refuse a width that does not fit, instead of letting settle() drop the opening.
      const offset = freeOffset(plan, opening.wallId, updated.width, opening.offset, opening.id)
      if (offset === null) return plan
      const draft = draftOf(plan)
      draft.openings[opening.id] = { ...updated, offset }
      return settle(plan, draft)
    }
    case 'updateRoom': {
      const room = plan.rooms[command.id]
      return room ? { ...plan, rooms: { ...plan.rooms, [room.id]: { ...room, ...command.change } } } : plan
    }
    case 'addItem': {
      const id: ItemId = `i${plan.nextId}`
      return { ...plan, nextId: plan.nextId + 1, items: { ...plan.items, [id]: tidyItem({ ...command.item, id }) } }
    }
    case 'updateItem': {
      const item = plan.items[command.id]
      return item ? { ...plan, items: { ...plan.items, [item.id]: tidyItem({ ...item, ...command.change }) } } : plan
    }
    case 'remove':
      return remove(plan, command.id)
    case 'rename':
      return { ...plan, name: command.name }
    case 'replace':
      return command.plan
  }
}

function freeOffset(plan: Plan, wallId: WallId, width: number, wanted: number, moving: OpeningId | null): number | null {
  const footprint = structureOf(plan).footprints.get(wallId)
  if (!footprint) return null
  const others = Object.values(plan.openings).filter((o) => o.wallId === wallId && o.id !== moving)
  const offset = nearestFreeOffset(footprint.span, others, width, wanted)
  return offset === null ? null : roundMm(offset)
}

function withOpeningChange(opening: Opening, change: Extract<Command, { type: 'updateOpening' }>['change']): Opening {
  const { width = opening.width, height = opening.height } = change
  if (opening.kind === 'window') return { ...opening, width, height, sill: change.sill ?? opening.sill }
  const { style = opening.style, hinge = opening.hinge, swing = opening.swing } = change
  return { ...opening, width, height, style, hinge, swing }
}

function tidyItem(item: Item): Item {
  const rotation = ((Math.round(item.rotation * 10) / 10) % 360 + 360) % 360
  return { ...item, x: roundMm(item.x), y: roundMm(item.y), rotation }
}

function remove(plan: Plan, id: WallId | OpeningId | ItemId): Plan {
  if (isItemId(id)) {
    const items = { ...plan.items }
    delete items[id]
    return { ...plan, items }
  }
  const draft = draftOf(plan)
  if (isOpeningId(id)) {
    delete draft.openings[id]
    return settle(plan, draft)
  }
  const wall = plan.walls[id]
  if (!wall) return plan
  removeWall(draft, id)
  // A partition splits the wall it touches. Once it is gone, that wall becomes whole again.
  dissolveStraightCorner(draft, wall.a)
  dissolveStraightCorner(draft, wall.b)
  return settle(plan, draft)
}

const isItemId = (id: string): id is ItemId => id.startsWith('i')
const isOpeningId = (id: string): id is OpeningId => id.startsWith('o')

/** A short description for the undo and redo buttons, such as "move sofa". */
export function describeCommand(command: Command, before: Plan): string {
  const itemName = (type: ItemType | undefined) => (type ? entryOf(type).label.toLowerCase() : 'furniture')
  const openingName = (id: OpeningId) => before.openings[id]?.kind ?? 'opening'
  switch (command.type) {
    case 'addWalls':
      return command.segments.length > 1 ? 'draw room' : 'draw wall'
    case 'moveCorners':
      return 'move corner'
    case 'dragWall':
      return 'move wall'
    case 'resizeWall':
      return 'set wall length'
    case 'updateWalls':
      return command.ids.length > 1 ? 'change all walls' : 'change wall'
    case 'addOpening':
      return `add ${command.spec.kind}`
    case 'moveOpening':
      return `move ${openingName(command.id)}`
    case 'updateOpening':
      return `change ${openingName(command.id)}`
    case 'updateRoom':
      return `change ${before.rooms[command.id]?.name ?? 'room'}`
    case 'addItem':
      return `add ${itemName(command.item.type)}`
    case 'updateItem': {
      const { x, y, rotation } = command.change
      const verb = x !== undefined || y !== undefined ? 'move' : rotation !== undefined ? 'rotate' : 'change'
      return `${verb} ${itemName(before.items[command.id]?.type)}`
    }
    case 'remove':
      if (isItemId(command.id)) return `delete ${itemName(before.items[command.id]?.type)}`
      return isOpeningId(command.id) ? `delete ${openingName(command.id)}` : 'delete wall'
    case 'rename':
      return 'rename plan'
    case 'replace':
      return `open ${command.plan.name}`
  }
}
