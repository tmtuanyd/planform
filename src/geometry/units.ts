export type UnitSystem = 'metric' | 'imperial'

const INCH = 25.4
const FOOT = 304.8

/** Spacing of the drawing grid: 10 cm, or 6 inches. */
export const gridStep = (units: UnitSystem): number => (units === 'metric' ? 100 : FOOT / 2)

/** The step for nudging with the arrow keys. */
export const nudgeStep = (units: UnitSystem): number => (units === 'metric' ? 10 : INCH)

export function formatLength(mm: number, units: UnitSystem): string {
  if (units === 'metric') return `${(mm / 1000).toFixed(2)} m`
  const halves = Math.round((mm / INCH) * 2)
  const feet = Math.trunc(halves / 24)
  const inches = Math.abs(halves % 24) / 2
  const whole = Math.floor(inches)
  const text = `${whole === 0 && inches > 0 ? '' : whole}${inches > whole ? '½' : ''}`
  return `${feet}' ${text}"`
}

/** For fields and small parts: below a metre, centimetres read better than 0.10 m. */
export function formatSize(mm: number, units: UnitSystem): string {
  return units === 'metric' && mm < 1000 ? `${Math.round(mm) / 10} cm` : formatLength(mm, units)
}

export function formatArea(mm2: number, units: UnitSystem): string {
  if (units === 'metric') return `${(mm2 / 1e6).toFixed(1)} m²`
  return `${Math.round(mm2 / (FOOT * FOOT)).toLocaleString('en')} ft²`
}

const NUMBER = String.raw`(\d+(?:[.,]\d+)?|[.,]\d+)`
const METRIC = new RegExp(`^${NUMBER}\\s*(mm|cm|m)?$`)
const FEET_INCHES = new RegExp(`^${NUMBER}\\s*(?:'|′|ft)\\s*(?:${NUMBER}\\s*(½)?\\s*(?:"|″|in)?)?$`)
const INCHES = new RegExp(`^${NUMBER}\\s*(?:"|″|in)$`)
const TWO_NUMBERS = new RegExp(`^${NUMBER}\\s+${NUMBER}$`)

const toNumber = (text: string | undefined): number => Number((text ?? '0').replace(',', '.'))

/**
 * Reads a typed length and returns millimetres, or null when it is not a positive length.
 * A unit always wins over the current system, so "10'6" works in a metric plan. A bare number
 * means metres (or millimetres from 100 up) in metric, and feet in imperial.
 */
export function parseLength(text: string, units: UnitSystem): number | null {
  const input = text.trim().toLowerCase()
  const positive = (mm: number) => (Number.isFinite(mm) && mm > 0 ? mm : null)

  const feetInches = FEET_INCHES.exec(input)
  if (feetInches) return positive(toNumber(feetInches[1]) * FOOT + (toNumber(feetInches[2]) + (feetInches[3] ? 0.5 : 0)) * INCH)
  const inches = INCHES.exec(input)
  if (inches) return positive(toNumber(inches[1]) * INCH)
  if (units === 'imperial') {
    const pair = TWO_NUMBERS.exec(input)
    if (pair) return positive(toNumber(pair[1]) * FOOT + toNumber(pair[2]) * INCH)
  }
  const metric = METRIC.exec(input)
  if (!metric) return null
  const value = toNumber(metric[1])
  switch (metric[2]) {
    case 'mm':
      return positive(value)
    case 'cm':
      return positive(value * 10)
    case 'm':
      return positive(value * 1000)
    default:
      if (units === 'imperial') return positive(value * FOOT)
      return positive(value >= 100 ? value : value * 1000)
  }
}

const BARE_NUMBER = new RegExp(`^${NUMBER}$`)

/**
 * Reads a length for a field with known limits. A bare number is metres or feet as usual, but
 * when that is impossible here and centimetres or inches would fit, it means those: "12" in a
 * wall thickness field is 12 cm. Returns null when the text is not a length at all.
 */
export function parseLengthWithin(text: string, units: UnitSystem, [min, max]: readonly [number, number]): number | null {
  const input = text.trim()
  if (min === 0 && /^0+$/.test(input)) return 0
  const length = parseLength(input, units)
  const isPossible = length !== null && length >= min && length <= max
  if (isPossible || !BARE_NUMBER.test(input)) return length
  const smaller = toNumber(input) * (units === 'metric' ? 10 : INCH)
  return smaller >= min && smaller <= max ? smaller : length
}
