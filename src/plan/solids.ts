import { entryOf } from '../catalogue/catalogue.ts'
import { makeBlocker, type Blocker } from '../geometry/collision.ts'
import type { WallFootprint } from '../geometry/joins.ts'
import { boundsOf, boundsOverlap, convexOverlap, type Bounds, type Polygon } from '../geometry/polygon.ts'
import { add, rotate, scale, type Point } from '../geometry/vec.ts'
import type { Door, Item, ItemId, Opening, Plan, WallId } from './schema.ts'
import { structureOf } from './structure.ts'

const radians = (degrees: number) => (degrees * Math.PI) / 180

export interface ItemSize {
  width: number
  depth: number
  height: number
}

export function sizeOf(item: Pick<Item, 'type'>): ItemSize {
  const { width, depth, height } = entryOf(item.type)
  return { width, depth, height }
}

export function itemOutline(item: Item): Point[] {
  const { width, depth } = sizeOf(item)
  const corners = [
    { x: -width / 2, y: -depth / 2 },
    { x: width / 2, y: -depth / 2 },
    { x: width / 2, y: depth / 2 },
    { x: -width / 2, y: depth / 2 },
  ]
  return corners.map((corner) => add(item, rotate(corner, radians(item.rotation))))
}

/** A point on the wall's centre line, moved sideways: positive is towards the right face. */
export function wallPoint(wall: WallFootprint, along: number, sideways: number): Point {
  return add(add(wall.a, scale(wall.dir, along)), scale({ x: -wall.dir.y, y: wall.dir.x }, sideways))
}

export function openingOutline(wall: WallFootprint, opening: Pick<Opening, 'offset' | 'width'>): Point[] {
  const half = wall.thickness / 2
  const [from, to] = [opening.offset - opening.width / 2, opening.offset + opening.width / 2]
  return [wallPoint(wall, from, -half), wallPoint(wall, to, -half), wallPoint(wall, to, half), wallPoint(wall, from, half)]
}

export interface DoorLeaf {
  pivot: Point
  /** The free edge of the leaf when closed and when fully open. */
  closed: Point
  open: Point
  width: number
}

/** The leaves of a door that swings, for the plan symbol, the 3D leaf and the clearance check. */
export function doorLeaves(wall: WallFootprint, door: Door): DoorLeaf[] {
  const side = door.swing === 'right' ? wall.thickness / 2 : -wall.thickness / 2
  const [from, to] = [door.offset - door.width / 2, door.offset + door.width / 2]
  const leaf = (pivotAt: number, closedAt: number): DoorLeaf => {
    const width = Math.abs(closedAt - pivotAt)
    return {
      pivot: wallPoint(wall, pivotAt, side),
      closed: wallPoint(wall, closedAt, side),
      open: wallPoint(wall, pivotAt, side + Math.sign(side) * width),
      width,
    }
  }
  switch (door.style) {
    case 'hinged':
      return [door.hinge === 'start' ? leaf(from, to) : leaf(to, from)]
    case 'double':
      return [leaf(from, door.offset), leaf(to, door.offset)]
    case 'sliding':
    case 'open':
      return []
  }
}

/** The floor a door leaf sweeps over, as a convex fan. */
function sweptArea({ pivot, closed, open, width }: DoorLeaf): Polygon {
  const towards = (t: number): Point => {
    const mixed = { x: (closed.x - pivot.x) * (1 - t) + (open.x - pivot.x) * t, y: (closed.y - pivot.y) * (1 - t) + (open.y - pivot.y) * t }
    return add(pivot, scale(mixed, width / Math.hypot(mixed.x, mixed.y)))
  }
  return [pivot, closed, towards(0.33), towards(0.67), open]
}

/** The convex parts of a wall that are solid at floor level: everything except doorways. */
function solidParts(wall: WallFootprint, doors: readonly Door[]): Polygon[] {
  const half = wall.thickness / 2
  const parts: Polygon[] = []
  let from = wall.span[0]
  const block = (start: number, end: number) => {
    if (end - start > 1) parts.push([wallPoint(wall, start, -half), wallPoint(wall, end, -half), wallPoint(wall, end, half), wallPoint(wall, start, half)])
  }
  for (const door of [...doors].sort((p, q) => p.offset - q.offset)) {
    block(from, door.offset - door.width / 2)
    from = door.offset + door.width / 2
  }
  block(from, wall.span[1])
  // Mitred ends are convex on their own.
  parts.push([wall.left[0], wallPoint(wall, wall.span[0], -half), wallPoint(wall, wall.span[0], half), wall.right[0], ...wall.startCap.slice(1).map((edge) => edge.from)])
  parts.push([wallPoint(wall, wall.span[1], -half), wall.left[1], ...wall.endCap.slice(1).map((edge) => edge.from), wall.right[1], wallPoint(wall, wall.span[1], half)])
  return parts
}

function doorsByWall(plan: Plan): Map<WallId, Door[]> {
  return Map.groupBy(
    Object.values(plan.openings).filter((opening) => opening.kind === 'door'),
    (door) => door.wallId,
  )
}

const HEAD_HEIGHT = 1900
const STEP_HEIGHT = 60

/** What stops someone walking through the home: walls between doorways, and furniture. */
export function walkBlockers(plan: Plan): Blocker[] {
  const doors = doorsByWall(plan)
  const polygons: Polygon[] = []
  for (const [wallId, footprint] of structureOf(plan).footprints) polygons.push(...solidParts(footprint, doors.get(wallId) ?? []))
  for (const item of Object.values(plan.items)) {
    const { elevation } = entryOf(item.type)
    const isInTheWay = elevation < HEAD_HEIGHT && elevation + sizeOf(item).height > STEP_HEIGHT && entryOf(item.type).stacking !== 'flat'
    if (isInTheWay) polygons.push(itemOutline(item))
  }
  return polygons.map(makeBlocker).filter((blocker) => blocker !== null)
}

export type Conflict =
  | { kind: 'item'; items: [ItemId, ItemId] }
  | { kind: 'wall'; items: [ItemId]; wallId: WallId }
  | { kind: 'door'; items: [ItemId]; doorId: Door['id'] }

/** Contact this shallow is treated as touching, so furniture can stand against a wall. */
const TOLERANCE = 5

/** Furniture that overlaps other furniture, stands in a wall, or blocks a door. */
export function findConflicts(plan: Plan): Conflict[] {
  const solids = Object.values(plan.items)
    .map((item) => {
      const outline = itemOutline(item)
      const { elevation, stacking } = entryOf(item.type)
      return { item, outline, bounds: boundsOf(outline) as Bounds, low: elevation, high: elevation + sizeOf(item).height, stacking }
    })
    .sort((p, q) => p.bounds.minX - q.bounds.minX)
  const conflicts: Conflict[] = []

  solids.forEach((first, i) => {
    if (first.stacking === 'flat') return
    for (let j = i + 1; j < solids.length; j++) {
      const second = solids[j]
      if (!second || second.bounds.minX > first.bounds.maxX) break
      const isTucked =
        (first.stacking === 'seat' && second.stacking === 'surface') || (first.stacking === 'surface' && second.stacking === 'seat')
      const isStacked = first.low >= second.high || second.low >= first.high
      if (second.stacking === 'flat' || isTucked || isStacked || !boundsOverlap(first.bounds, second.bounds, 0)) continue
      if (convexOverlap(first.outline, second.outline) > TOLERANCE) conflicts.push({ kind: 'item', items: [first.item.id, second.item.id] })
    }
  })

  const doors = doorsByWall(plan)
  for (const [wallId, footprint] of structureOf(plan).footprints) {
    const wallDoors = doors.get(wallId) ?? []
    const parts = solidParts(footprint, wallDoors)
    const bounds = boundsOf(footprint.polygon)
    const swings = wallDoors.flatMap((door) => doorLeaves(footprint, door).map((leaf) => ({ door, area: sweptArea(leaf) })))
    const reach = swings.length > 0 ? Math.max(...swings.map((swing) => swing.door.width)) : 0
    for (const { item, outline, bounds: itemBounds, low, stacking } of solids) {
      if (!bounds || !boundsOverlap(bounds, itemBounds, reach)) continue
      if (parts.some((part) => convexOverlap(part, outline) > TOLERANCE)) conflicts.push({ kind: 'wall', items: [item.id], wallId })
      if (stacking === 'flat') continue
      for (const { door, area } of swings) {
        if (low < door.height && convexOverlap(area, outline) > 40) conflicts.push({ kind: 'door', items: [item.id], doorId: door.id })
      }
    }
  }
  return conflicts
}
