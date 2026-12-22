/**
 * Plan coordinates are millimetres with x to the right and y down, as on screen.
 * The 3D view maps (x, y) to (x, z), so nothing is mirrored between the two views.
 */
export interface Point {
  readonly x: number
  readonly y: number
}

export const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y })
export const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y })
export const scale = (a: Point, k: number): Point => ({ x: a.x * k, y: a.y * k })
export const dot = (a: Point, b: Point): number => a.x * b.x + a.y * b.y
export const cross = (a: Point, b: Point): number => a.x * b.y - a.y * b.x
export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y)
export const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

/** Unit direction from a to b, or null when the points coincide. */
export function direction(a: Point, b: Point): Point | null {
  const d = distance(a, b)
  return d < 1e-9 ? null : { x: (b.x - a.x) / d, y: (b.y - a.y) / d }
}

/** The normal pointing to the right hand of someone walking along `d` (y is down). */
export const rightNormal = (d: Point): Point => ({ x: -d.y, y: d.x })

/** Rotates clockwise on screen, because y is down. */
export function rotate(p: Point, radians: number): Point {
  const c = Math.cos(radians)
  const s = Math.sin(radians)
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c }
}

/** Stored coordinates keep 0.01 mm, which represents 1/4" exactly and keeps files readable. */
export const roundMm = (value: number): number => Math.round(value * 100) / 100
export const roundPoint = (p: Point): Point => ({ x: roundMm(p.x), y: roundMm(p.y) })

/** Intersection of two infinite lines, each given by a point and a direction. */
export function lineIntersection(p: Point, u: Point, q: Point, v: Point): Point | null {
  const denominator = cross(u, v)
  if (Math.abs(denominator) < 1e-9) return null
  return add(p, scale(u, cross(sub(q, p), v) / denominator))
}

export interface Projection {
  /** Distance from `a` along the segment direction. It is not clamped. */
  along: number
  /** Perpendicular distance from the line, always positive. */
  away: number
  point: Point
}

export function projectOnLine(p: Point, a: Point, b: Point): Projection | null {
  const d = direction(a, b)
  if (!d) return null
  const along = dot(sub(p, a), d)
  const point = add(a, scale(d, along))
  return { along, away: distance(p, point), point }
}

export function nearestOnSegment(p: Point, a: Point, b: Point): Point {
  const projection = projectOnLine(p, a, b)
  if (!projection || projection.along <= 0) return a
  return projection.along >= distance(a, b) ? b : projection.point
}

export const distanceToSegment = (p: Point, a: Point, b: Point): number => distance(p, nearestOnSegment(p, a, b))
