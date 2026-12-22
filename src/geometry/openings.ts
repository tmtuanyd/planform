/** The part of a door or window that matters along its wall: a centre and a width. */
export interface Slot {
  /** Distance from the wall's `a` corner to the centre of the opening. */
  readonly offset: number
  readonly width: number
}

/** Solid wall kept between openings, and between an opening and a corner. */
export const MIN_PIER = 50

/**
 * The free centre position closest to `wanted`, or null when the wall has no room left.
 * `span` is the straight part of the wall, from its footprint.
 */
export function nearestFreeOffset(
  span: readonly [number, number],
  taken: readonly Slot[],
  width: number,
  wanted: number,
): number | null {
  let from = span[0] + MIN_PIER
  let best: number | null = null
  const consider = (gapStart: number, gapEnd: number) => {
    const low = gapStart + width / 2
    const high = gapEnd - width / 2
    if (low > high + 1e-6) return
    const candidate = Math.min(Math.max(wanted, low), Math.max(low, high))
    if (best === null || Math.abs(candidate - wanted) < Math.abs(best - wanted)) best = candidate
  }
  for (const slot of [...taken].sort((p, q) => p.offset - q.offset)) {
    consider(from, slot.offset - slot.width / 2 - MIN_PIER)
    from = Math.max(from, slot.offset + slot.width / 2 + MIN_PIER)
  }
  consider(from, span[1] - MIN_PIER)
  return best
}

/** Moves openings as little as possible so they all fit, and reports those that cannot. */
export function fitSlots<T extends Slot>(span: readonly [number, number], slots: readonly T[]): { slot: T; offset: number | null }[] {
  const placed: Slot[] = []
  return slots.map((slot) => {
    const offset = nearestFreeOffset(span, placed, slot.width, slot.offset)
    if (offset !== null) placed.push({ offset, width: slot.width })
    return { slot, offset }
  })
}
