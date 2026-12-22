import { z } from 'zod'
import { FINISH_IDS, ITEM_TYPES } from '../catalogue/catalogue.ts'

/**
 * The one description of a plan document. Types are inferred from it, and every file, share
 * link and autosave is parsed with it, so data from outside can never have another shape.
 * All lengths are millimetres and all angles degrees.
 */

const serial = z.int().nonnegative()
const nodeId = z.templateLiteral(['n', serial])
const wallId = z.templateLiteral(['w', serial])
const openingId = z.templateLiteral(['o', serial])
const roomId = z.templateLiteral(['r', serial])
const itemId = z.templateLiteral(['i', serial])

/** One kilometre either way is far beyond any home and keeps the arithmetic exact. */
const coordinate = z.number().min(-1_000_000).max(1_000_000)
const label = z.string().trim().min(1).max(60)

export const LIMITS = {
  thickness: [40, 800],
  wallHeight: [300, 6000],
  openingWidth: [300, 6000],
  openingHeight: [300, 6000],
  sill: [0, 5000],
} as const satisfies Record<string, readonly [number, number]>

const within = ([min, max]: readonly [number, number]) => z.number().min(min).max(max)

export const FLOORS = ['oak', 'walnut', 'herringbone', 'tile', 'slate', 'terrazzo', 'concrete', 'carpet', 'deck', 'grass'] as const
const floor = z.enum(FLOORS)

const node = z.object({ id: nodeId, x: coordinate, y: coordinate })
const wall = z.object({ id: wallId, a: nodeId, b: nodeId, thickness: within(LIMITS.thickness), height: within(LIMITS.wallHeight) })

const openingBase = {
  id: openingId,
  wallId,
  /** From the wall's `a` corner to the centre of the opening. */
  offset: z.number().min(0).max(2_000_000),
  width: within(LIMITS.openingWidth),
  height: within(LIMITS.openingHeight),
}
const door = z.object({
  ...openingBase,
  kind: z.literal('door'),
  style: z.enum(['hinged', 'double', 'sliding', 'open']),
  /** Which end of the opening carries the hinges, and which side of the wall it opens to. */
  hinge: z.enum(['start', 'end']),
  swing: z.enum(['left', 'right']),
})
const window = z.object({ ...openingBase, kind: z.literal('window'), sill: within(LIMITS.sill) })
const opening = z.discriminatedUnion('kind', [door, window])

const room = z.object({
  id: roomId,
  name: label,
  floor,
  /** The corners around the room and a point inside it, used to recognise it after an edit. */
  nodes: z.array(nodeId).max(5000),
  anchor: z.object({ x: coordinate, y: coordinate }),
})

const item = z.object({
  id: itemId,
  type: z.enum(ITEM_TYPES),
  x: coordinate,
  y: coordinate,
  rotation: z.number().min(0).lt(360),
  finish: z.enum(FINISH_IDS),
})

const MAX_RECORDS = 20_000

export const planSchema = z
  .object({
    name: label,
    nodes: z.record(nodeId, node),
    walls: z.record(wallId, wall),
    openings: z.record(openingId, opening),
    rooms: z.record(roomId, room),
    items: z.record(itemId, item),
    /** The number for the next new id. Keeping it in the plan makes every command repeatable. */
    nextId: serial,
  })
  .superRefine((plan, context) => {
    const report = (path: (string | number)[], message: string) => context.addIssue({ code: 'custom', path, message })
    const tables = { nodes: plan.nodes, walls: plan.walls, openings: plan.openings, rooms: plan.rooms, items: plan.items }
    for (const [name, table] of Object.entries(tables)) {
      const entries = Object.entries(table)
      if (entries.length > MAX_RECORDS) report([name], `more than ${MAX_RECORDS} entries`)
      for (const [key, record] of entries) {
        if (key !== record.id) report([name, key], `is stored under the wrong id (${record.id})`)
        if (Number(key.slice(1)) >= plan.nextId) report([name, key], 'has an id that is not below nextId')
      }
    }
    for (const w of Object.values(plan.walls)) {
      if (!plan.nodes[w.a] || !plan.nodes[w.b]) report(['walls', w.id], 'refers to a corner that does not exist')
      if (w.a === w.b) report(['walls', w.id], 'starts and ends at the same corner')
    }
    for (const o of Object.values(plan.openings)) {
      if (!plan.walls[o.wallId]) report(['openings', o.id], 'refers to a wall that does not exist')
    }
  })

export type Plan = z.infer<typeof planSchema>
export type PlanNode = z.infer<typeof node>
export type Wall = z.infer<typeof wall>
export type Opening = z.infer<typeof opening>
export type Door = z.infer<typeof door>
export type Window = z.infer<typeof window>
export type Room = z.infer<typeof room>
export type Item = z.infer<typeof item>
export type Floor = z.infer<typeof floor>
export type NodeId = PlanNode['id']
export type WallId = Wall['id']
export type OpeningId = Opening['id']
export type RoomId = Room['id']
export type ItemId = Item['id']

export const emptyPlan = (name: string): Plan => ({ name, nodes: {}, walls: {}, openings: {}, rooms: {}, items: {}, nextId: 1 })

/** Outdoor floors have no ceiling and do not count towards the internal area. */
export const isOutdoor = (value: Floor): boolean => value === 'deck' || value === 'grass'
