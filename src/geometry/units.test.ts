import { describe, expect, it } from 'vitest'
import { formatArea, formatLength, parseLength } from './units.ts'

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

describe('formatting', () => {
  it('carries inches into feet when rounding', () => expect(formatLength(3657, 'imperial')).toBe('12\' 0"'))
  it('writes areas in the current system', () => {
    expect(formatArea(12_340_000, 'metric')).toBe('12.3 m²')
    expect(formatArea(9_290_304, 'imperial')).toBe('100 ft²')
  })
})
