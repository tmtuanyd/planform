import { describe, expect, it } from 'vitest'
import { formatArea, formatLength, parseLength, parseLengthWithin } from './units.ts'

describe('parseLength', () => {
  it.each([
    ['3.2', 3200],
    ['3,2', 3200],
    ['3.2 m', 3200],
    ['320cm', 3200],
    ['3200', 3200],
    ['3200 mm', 3200],
    ["10'6", 3200.4],
    ['10\' 6"', 3200.4],
    ['6 in', 152.4],
  ])('reads %s in a metric plan', (text, mm) => expect(parseLength(text, 'metric')).toBeCloseTo(mm, 6))

  it.each([
    ['10', 3048],
    ['10 6', 3200.4],
    ['10′ 6″', 3200.4],
    ['10ft', 3048],
    ['5′ 7½″', 1714.5],
    ['3.2m', 3200],
  ])('reads %s in an imperial plan', (text, mm) => expect(parseLength(text, 'imperial')).toBeCloseTo(mm, 6))

  it.each(['', 'wide', '-3', '0', '3 metres of wall', '1/0'])('refuses %j', (text) => expect(parseLength(text, 'metric')).toBeNull())

  it('reads back what it writes, to the nearest half inch', () => {
    for (const mm of [152.4, 1000, 2743.2, 3657.6, 4127.5]) {
      expect(Math.abs((parseLength(formatLength(mm, 'imperial'), 'imperial') ?? 0) - mm)).toBeLessThanOrEqual(6.4)
    }
  })
})

describe('parseLengthWithin', () => {
  const thickness = [40, 800] as const
  it('reads a bare number in the unit that is possible', () => {
    expect(parseLengthWithin('12', 'metric', thickness)).toBe(120)
    expect(parseLengthWithin('0.3', 'metric', thickness)).toBe(300)
    expect(parseLengthWithin('6', 'imperial', thickness)).toBeCloseTo(152.4, 6)
    expect(parseLengthWithin('1.2', 'metric', [300, 6000])).toBe(1200)
  })
  it('keeps an impossible length, so the field can say what is allowed', () => {
    expect(parseLengthWithin('5 m', 'metric', thickness)).toBe(5000)
    expect(parseLengthWithin('thick', 'metric', thickness)).toBeNull()
  })
  it('accepts zero only where zero is allowed', () => {
    expect(parseLengthWithin('0', 'metric', [0, 5000])).toBe(0)
    expect(parseLengthWithin('0', 'metric', thickness)).toBeNull()
  })
})

describe('formatting', () => {
  it('carries inches into feet when rounding', () => expect(formatLength(3657, 'imperial')).toBe('12\' 0"'))
  it('writes areas in the current system', () => {
    expect(formatArea(12_340_000, 'metric')).toBe('12.3 m²')
    expect(formatArea(9_290_304, 'imperial')).toBe('100 ft²')
  })
})
