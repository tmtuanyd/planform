import type { ItemId, NodeId, OpeningId, Plan, RoomId, WallId } from './schema.ts'

/** Anything a user can select. The first letter of an id says which table it lives in. */
export type EntityId = NodeId | WallId | OpeningId | RoomId | ItemId

export const isNodeId = (id: string): id is NodeId => /^n\d+$/.test(id)
export const isWallId = (id: string): id is WallId => /^w\d+$/.test(id)
export const isOpeningId = (id: string): id is OpeningId => /^o\d+$/.test(id)
export const isRoomId = (id: string): id is RoomId => /^r\d+$/.test(id)
export const isItemId = (id: string): id is ItemId => /^i\d+$/.test(id)
export const isEntityId = (id: string): id is EntityId =>
  isNodeId(id) || isWallId(id) || isOpeningId(id) || isRoomId(id) || isItemId(id)

export function exists(plan: Plan, id: EntityId): boolean {
  if (isNodeId(id)) return id in plan.nodes
  if (isWallId(id)) return id in plan.walls
  if (isOpeningId(id)) return id in plan.openings
  if (isRoomId(id)) return id in plan.rooms
  return id in plan.items
}
