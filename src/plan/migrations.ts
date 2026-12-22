import { z } from 'zod'

/**
 * Format history
 * 1: first format.
 * 2: items carry their own width and depth, and rooms have a wall paint.
 *
 * A migration works on data that has not been validated yet, so it changes only what it
 * understands and leaves the rest for the schema to judge.
 */

/** Sizes that version 1 took from the catalogue. Frozen here, because the catalogue may change. */
const VERSION_1_SIZES: Record<string, readonly [width: number, depth: number]> = {
  sofa: [2200, 920],
  cornerSofa: [2700, 1650],
  armchair: [820, 820],
  coffeeTable: [1100, 600],
  sideTable: [450, 450],
  mediaUnit: [1800, 420],
  bookcase: [1000, 320],
  rug: [2400, 1700],
  floorLamp: [400, 400],
  plant: [500, 500],
  diningTable: [1800, 900],
  roundTable: [1100, 1100],
  diningChair: [460, 520],
  barStool: [400, 400],
  pendant: [420, 420],
  doubleBed: [1700, 2120],
  singleBed: [980, 2100],
  nightstand: [450, 400],
  wardrobe: [1800, 600],
  dresser: [1200, 480],
  baseUnit: [1200, 620],
  sinkUnit: [900, 620],
  hobUnit: [600, 620],
  wallUnit: [1200, 350],
  fridge: [600, 660],
  island: [1900, 900],
  toilet: [380, 660],
  basin: [800, 480],
  bath: [1700, 750],
  shower: [900, 900],
  washer: [600, 600],
  desk: [1400, 700],
  officeChair: [600, 600],
}

const version1 = z.looseObject({
  rooms: z.record(z.string(), z.looseObject({})),
  items: z.record(z.string(), z.looseObject({ type: z.string() })),
})

function from1To2(input: unknown): unknown {
  const plan = version1.safeParse(input)
  if (!plan.success) return input
  const rooms = Object.entries(plan.data.rooms).map(([id, room]) => [id, { ...room, paint: 'white' }])
  const items = Object.entries(plan.data.items).map(([id, item]) => {
    const size = VERSION_1_SIZES[item.type]
    return [id, size ? { ...item, width: size[0], depth: size[1] } : item]
  })
  return { ...plan.data, rooms: Object.fromEntries(rooms), items: Object.fromEntries(items) }
}

/** Each step upgrades from the version it is stored under to the next one. */
const STEPS: Record<number, (plan: unknown) => unknown> = { 1: from1To2 }

export function migrate(plan: unknown, from: number, to: number): unknown {
  let current = plan
  for (let version = from; version < to; version++) current = STEPS[version]?.(current) ?? current
  return current
}
