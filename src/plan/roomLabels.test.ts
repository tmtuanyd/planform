import { describe, expect, it } from 'vitest'
import type { DetectedRoom } from '../geometry/rooms.ts'
import { SAMPLES } from '../samples/samples.ts'
import { labelObstacles, layoutRoomLabel } from './roomLabels.ts'
import { roomRegions } from './structure.ts'

const room = (width: number, height: number) =>
  ({
    outline: [
      { x: 0, y: 0 },
      { x: width, y: 0 },
      { x: width, y: height },
      { x: 0, y: height },
    ],
    holes: [],
    label: { x: width / 2, y: height / 2 },
  }) as unknown as DetectedRoom

const text = (region: DetectedRoom, size: number) => layoutRoomLabel('Second conservatory', ['10.9 m²'], region, size, [])?.lines.map((line) => line.text)

describe('layoutRoomLabel', () => {
  it('wraps, then drops the name, then the label as the room gets smaller on screen', () => {
    expect(text(room(4000, 3000), 200)).toEqual(['Second conservatory', '10.9 m²'])
    expect(text(room(1500, 3000), 200)).toEqual(['Second', 'conservatory', '10.9 m²'])
    expect(text(room(1000, 3000), 200)).toEqual(['10.9 m²'])
    expect(text(room(500, 3000), 200)).toBeUndefined()
  })

  it.each(SAMPLES)('labels every room of $id at reading size', ({ create }) => {
    const plan = create()
    const obstacles = labelObstacles(plan)
    for (const { room: record, region } of roomRegions(plan)) {
      expect(layoutRoomLabel(record.name, ['10 m²'], region, 150, obstacles), record.name).not.toBeNull()
    }
  })
})
