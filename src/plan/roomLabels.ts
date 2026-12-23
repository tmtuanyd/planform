import { entryOf } from '../catalogue/catalogue.ts'
import { placeLabel, type LabelSpot, type Obstacle } from '../geometry/labelFit.ts'
import { boundsOf } from '../geometry/polygon.ts'
import type { DetectedRoom } from '../geometry/rooms.ts'
import type { Plan } from './schema.ts'
import { doorLeaves, itemOutline } from './solids.ts'
import { structureOf } from './structure.ts'

/** Average letter width and line height of the label font, in font sizes. */
const LETTER = 0.58
export const LINE = 1.25
/** From the top of a line to the foot of its letters. */
const BASELINE = 0.95

/** Everything drawn on the floor that a room label should keep clear of. */
export function labelObstacles(plan: Plan): Obstacle[] {
  const items = Object.values(plan.items).map((item) => ({ outline: itemOutline(item), weight: entryOf(item.type).stacking === 'flat' ? 0.2 : 1 }))
  const { footprints } = structureOf(plan)
  const doors = Object.values(plan.openings).flatMap((opening) => {
    const wall = footprints.get(opening.wallId)
    if (!wall || opening.kind !== 'door') return []
    return doorLeaves(wall, opening).map((leaf) => ({ outline: [leaf.pivot, leaf.closed, leaf.open], weight: 0.7 }))
  })
  return [...items, ...doors].flatMap(({ outline, weight }) => {
    const bounds = boundsOf(outline)
    return bounds ? [{ ...bounds, weight }] : []
  })
}

export interface RoomLabelLayout {
  x: number
  lines: { text: string; y: number; isName: boolean }[]
}

/**
 * Lays out a room's name with details under it where they hide the least furniture. A name too
 * long for its room wraps, then gives way to the details alone. Null when nothing fits.
 *
 * @param size font size in plan millimetres
 */
export function layoutRoomLabel(name: string, details: readonly string[], region: DetectedRoom, size: number, obstacles: readonly Obstacle[]): RoomLabelLayout | null {
  const words = name.split(/\s+/)
  // A less wanted layout has to win by its penalty, so labels do not wrap to dodge a chair leg.
  const layouts = [
    { names: [name], penalty: 0 },
    ...(words.length > 1 ? [{ names: wrap(words), penalty: 0.15 }] : []),
  ]
  const fit = (names: readonly string[]): LabelSpot | null => {
    const lines = [...names, ...details]
    const width = (Math.max(...lines.map((line) => line.length)) * LETTER + 0.4) * size
    return placeLabel([region.outline, ...region.holes], region.label, width, (lines.length * LINE + 0.2) * size, obstacles)
  }
  let best: { names: readonly string[]; spot: LabelSpot; cost: number } | null = null
  for (const { names, penalty } of layouts) {
    const spot = fit(names)
    if (spot && (!best || spot.cost + penalty < best.cost)) best = { names, spot, cost: spot.cost + penalty }
  }
  if (!best) {
    const spot = fit([])
    if (!spot) return null
    best = { names: [], spot, cost: spot.cost }
  }
  const { names, spot } = best
  const lines = [...names.map((text) => ({ text, isName: true })), ...details.map((text) => ({ text, isName: false }))]
  const top = spot.at.y - (lines.length * LINE * size) / 2
  return { x: spot.at.x, lines: lines.map((line, i) => ({ ...line, y: top + (i * LINE + BASELINE) * size })) }
}

/** Splits words over two lines of the most even length. */
function wrap(words: readonly string[]): string[] {
  const splits = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')])
  const longest = (lines: readonly string[]) => Math.max(...lines.map((line) => line.length))
  return splits.reduce((best, split) => (longest(split) < longest(best) ? split : best))
}
