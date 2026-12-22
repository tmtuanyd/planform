import { boundsOf, boundsOverlap, type Bounds } from '../geometry/polygon.ts'
import { distance, lineIntersection, projectOnLine, roundMm, roundPoint, sub, type Point } from '../geometry/vec.ts'
import type { NodeId, Opening, Plan, PlanNode, Wall, WallId } from './schema.ts'

/**
 * A private, mutable copy of the structural tables. Commands work on a draft and hand back a
 * new plan, so callers only ever see immutable documents.
 */
export interface Draft {
  nodes: Plan['nodes']
  walls: Plan['walls']
  openings: Plan['openings']
  nextId: number
}

export const draftOf = (plan: Plan): Draft => ({
  nodes: { ...plan.nodes },
  walls: { ...plan.walls },
  openings: { ...plan.openings },
  nextId: plan.nextId,
})

/** A corner this close to a wall is on it. */
const CONTACT_DISTANCE = 1

/**
 * Corners this close are the same corner. It must be larger than the contact distance.
 * With equal values, two corners just too far apart to merge can each lie on the wall that
 * leads to the other, and splitting would go back and forth between them for ever. With a
 * larger one, a corner on a wall is always clear of its ends, so every split leaves strictly
 * shorter walls and the process has to finish.
 */
const MERGE_DISTANCE = 2

export function addNode(draft: Draft, at: Point): PlanNode {
  const node: PlanNode = { id: `n${draft.nextId++}`, ...roundPoint(at) }
  draft.nodes[node.id] = node
  return node
}

export function addWall(draft: Draft, a: NodeId, b: NodeId, shape: Pick<Wall, 'thickness' | 'height'>): void {
  const id: WallId = `w${draft.nextId++}`
  draft.walls[id] = { id, a, b, thickness: shape.thickness, height: shape.height }
}

const serial = (id: string): number => Number(id.slice(1))

export function endsOf(draft: Pick<Draft, 'nodes'>, wall: Wall): [PlanNode, PlanNode] {
  const a = draft.nodes[wall.a]
  const b = draft.nodes[wall.b]
  if (!a || !b) throw new Error(`Wall ${wall.id} refers to a missing corner`)
  return [a, b]
}

const wallLength = (draft: Draft, wall: Wall): number => distance(...endsOf(draft, wall))

/** The same opening described from the other end of its wall. */
function reversed<T extends Opening>(opening: T, length: number): T {
  const offset = roundMm(length - opening.offset)
  if (opening.kind === 'window') return { ...opening, offset }
  return {
    ...opening,
    offset,
    hinge: opening.hinge === 'start' ? 'end' : 'start',
    swing: opening.swing === 'left' ? 'right' : 'left',
  }
}

/** Hands the openings of `from` to `to`, whose `a` corner is `shift` before that of `from`. */
function transferOpenings(draft: Draft, from: Wall, to: Wall, options: { isReversed: boolean; shift: number }): void {
  const length = wallLength(draft, from)
  for (const opening of Object.values(draft.openings)) {
    if (opening.wallId !== from.id) continue
    const turned = options.isReversed ? reversed(opening, length) : opening
    draft.openings[opening.id] = { ...turned, wallId: to.id, offset: roundMm(turned.offset + options.shift) }
  }
}

/**
 * Restores the rule that everything else relies on: walls meet only at shared corners. It
 * joins corners that coincide, and splits walls where another wall crosses or touches them.
 */
export function planarise(draft: Draft): void {
  // A split can bend a wall by up to the contact distance and make it touch something else.
  do {
    mergeCorners(draft)
    removeDuplicateWalls(draft)
  } while (splitAtContacts(draft))
  const used = new Set(Object.values(draft.walls).flatMap((wall) => [wall.a, wall.b]))
  for (const node of Object.values(draft.nodes)) if (!used.has(node.id)) delete draft.nodes[node.id]
}

function mergeCorners(draft: Draft): void {
  const byX = Object.values(draft.nodes).sort((p, q) => p.x - q.x || serial(p.id) - serial(q.id))
  const replacement = new Map<NodeId, NodeId>()
  byX.forEach((node, i) => {
    if (replacement.has(node.id)) return
    for (let j = i + 1; j < byX.length; j++) {
      const other = byX[j]
      if (!other || other.x - node.x > MERGE_DISTANCE) break
      if (!replacement.has(other.id) && distance(node, other) <= MERGE_DISTANCE) replacement.set(other.id, node.id)
    }
  })
  if (replacement.size === 0) return
  for (const id of replacement.keys()) delete draft.nodes[id]
  for (const wall of Object.values(draft.walls)) {
    const a = replacement.get(wall.a) ?? wall.a
    const b = replacement.get(wall.b) ?? wall.b
    if (a !== wall.a || b !== wall.b) draft.walls[wall.id] = { ...wall, a, b }
  }
}

function removeDuplicateWalls(draft: Draft): void {
  const byCorners = new Map<string, Wall>()
  for (const wall of Object.values(draft.walls).sort((p, q) => serial(p.id) - serial(q.id))) {
    if (wall.a === wall.b) {
      removeWall(draft, wall.id)
      continue
    }
    const key = [wall.a, wall.b].sort().join()
    const kept = byCorners.get(key)
    if (!kept) {
      byCorners.set(key, wall)
      continue
    }
    transferOpenings(draft, wall, kept, { isReversed: wall.a !== kept.a, shift: 0 })
    delete draft.walls[wall.id]
  }
}

export function removeWall(draft: Draft, id: WallId): void {
  delete draft.walls[id]
  for (const opening of Object.values(draft.openings)) if (opening.wallId === id) delete draft.openings[opening.id]
}

function splitAtContacts(draft: Draft): boolean {
  const entries = Object.values(draft.walls)
    .map((wall) => {
      const [a, b] = endsOf(draft, wall)
      return { wall, a, b, bounds: boundsOf([a, b]) as Bounds, cuts: new Map<NodeId, number>() }
    })
    .sort((p, q) => p.bounds.minX - q.bounds.minX)
  type Entry = (typeof entries)[number]

  const touch = (entry: Entry, node: PlanNode): boolean => {
    if (node.id === entry.a.id || node.id === entry.b.id) return true
    const projection = projectOnLine(node, entry.a, entry.b)
    if (!projection || projection.away > CONTACT_DISTANCE) return false
    if (projection.along <= 0 || projection.along >= distance(entry.a, entry.b)) return false
    entry.cuts.set(node.id, projection.along)
    return true
  }

  entries.forEach((first, i) => {
    // Sorted by left edge, so the scan stops at the first wall that starts beyond this one.
    for (let j = i + 1; j < entries.length; j++) {
      const second = entries[j]
      if (!second || second.bounds.minX > first.bounds.maxX + CONTACT_DISTANCE) break
      if (!boundsOverlap(first.bounds, second.bounds, CONTACT_DISTANCE)) continue
      const contacts = [touch(first, second.a), touch(first, second.b), touch(second, first.a), touch(second, first.b)]
      if (contacts.includes(true)) continue
      const crossing = segmentCrossing(first, second)
      if (!crossing) continue
      const node = addNode(draft, crossing)
      first.cuts.set(node.id, distance(first.a, node))
      second.cuts.set(node.id, distance(second.a, node))
    }
  })

  const split = entries.filter((entry) => entry.cuts.size > 0)
  for (const { wall, cuts } of split) splitWall(draft, wall, cuts)
  return split.length > 0
}

function segmentCrossing(p: { a: Point; b: Point }, q: { a: Point; b: Point }): Point | null {
  const point = lineIntersection(p.a, sub(p.b, p.a), q.a, sub(q.b, q.a))
  if (!point) return null
  const isInside = [p, q].every(({ a, b }) => {
    const projection = projectOnLine(point, a, b)
    return projection !== null && projection.along > 0 && projection.along < distance(a, b)
  })
  return isInside ? point : null
}

/** Replaces a wall with pieces between the given corners. The first piece keeps the id. */
function splitWall(draft: Draft, wall: Wall, cuts: ReadonlyMap<NodeId, number>): void {
  const stops = [...cuts].sort((p, q) => p[1] - q[1])
  const openings = Object.values(draft.openings).filter((opening) => opening.wallId === wall.id)
  let a = wall.a
  let start = 0
  const pieces = [...stops, [wall.b, Infinity] as const].map(([b, end], i) => {
    const id: WallId = i === 0 ? wall.id : `w${draft.nextId++}`
    const piece = { wall: { ...wall, id, a, b }, start, end }
    a = b
    start = end
    return piece
  })
  for (const piece of pieces) draft.walls[piece.wall.id] = piece.wall
  for (const opening of openings) {
    const piece = pieces.find((candidate) => opening.offset < candidate.end)
    if (piece) draft.openings[opening.id] = { ...opening, wallId: piece.wall.id, offset: roundMm(opening.offset - piece.start) }
  }
}

/** Joins the two walls at a corner back into one, when the corner no longer serves a purpose. */
export function dissolveStraightCorner(draft: Draft, id: NodeId): void {
  const node = draft.nodes[id]
  const [first, second, third] = Object.values(draft.walls).filter((wall) => wall.a === id || wall.b === id)
  if (!node || !first || !second || third) return
  if (first.thickness !== second.thickness || first.height !== second.height) return
  const start = first.a === id ? first.b : first.a
  const end = second.a === id ? second.b : second.a
  const [from, to] = [draft.nodes[start], draft.nodes[end]]
  const projection = from && to ? projectOnLine(node, from, to) : null
  if (!from || !to || !projection || projection.away > CONTACT_DISTANCE || projection.along <= 0 || projection.along >= distance(from, to)) return
  const merged: Wall = { ...first, a: start, b: end }
  const shift = wallLength(draft, first)
  transferOpenings(draft, first, merged, { isReversed: first.b !== id, shift: 0 })
  transferOpenings(draft, second, merged, { isReversed: second.a !== id, shift })
  delete draft.walls[second.id]
  delete draft.nodes[id]
  draft.walls[merged.id] = merged
}
