/** Direction towards the sun in the 3D scene: x east, y up, z south. */
export interface SunPosition {
  direction: readonly [number, number, number]
  /** Height above the horizon in radians. Negative at night. */
  altitude: number
}

const LATITUDE = (45 * Math.PI) / 180
const DECLINATION = (15 * Math.PI) / 180 // Late April or mid August.

/**
 * The standard solar position formula for a fixed temperate latitude and day. It gives
 * believable daylight, not a study for a real site.
 */
export function sunPosition(hour: number): SunPosition {
  const hourAngle = ((hour - 12) * Math.PI) / 12
  const up = Math.sin(LATITUDE) * Math.sin(DECLINATION) + Math.cos(LATITUDE) * Math.cos(DECLINATION) * Math.cos(hourAngle)
  const west = Math.cos(DECLINATION) * Math.sin(hourAngle)
  const south = Math.sin(LATITUDE) * Math.cos(DECLINATION) * Math.cos(hourAngle) - Math.cos(LATITUDE) * Math.sin(DECLINATION)
  return { direction: [-west, up, south], altitude: Math.asin(up) }
}
