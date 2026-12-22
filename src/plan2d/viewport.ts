import type { Bounds } from '../geometry/polygon.ts'
import type { Point } from '../geometry/vec.ts'

/** Which part of the plan is on screen: the plan point at the top left, and pixels per mm. */
export interface Viewport {
  readonly x: number
  readonly y: number
  readonly scale: number
}

export interface Size {
  readonly width: number
  readonly height: number
}

const MIN_SCALE = 0.005
const MAX_SCALE = 1.5

export const toPlan = (view: Viewport, screen: Point): Point => ({ x: view.x + screen.x / view.scale, y: view.y + screen.y / view.scale })
export const toScreen = (view: Viewport, plan: Point): Point => ({ x: (plan.x - view.x) * view.scale, y: (plan.y - view.y) * view.scale })

export const panBy = (view: Viewport, dx: number, dy: number): Viewport => ({ ...view, x: view.x - dx / view.scale, y: view.y - dy / view.scale })

/** Zooms while the plan point under `focus` stays where it is on screen. */
export function zoomAt(view: Viewport, focus: Point, factor: number): Viewport {
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, view.scale * factor))
  const anchor = toPlan(view, focus)
  return { scale, x: anchor.x - focus.x / scale, y: anchor.y - focus.y / scale }
}

export function fitTo(bounds: Bounds | null, size: Size, padding: number): Viewport {
  const { minX, minY, maxX, maxY } = bounds ?? { minX: 0, minY: 0, maxX: 8000, maxY: 6000 }
  const scale = Math.min(
    MAX_SCALE,
    Math.max(MIN_SCALE, Math.min((size.width - 2 * padding) / Math.max(maxX - minX, 1000), (size.height - 2 * padding) / Math.max(maxY - minY, 1000))),
  )
  return { scale, x: (minX + maxX) / 2 - size.width / scale / 2, y: (minY + maxY) / 2 - size.height / scale / 2 }
}

/** The drawing scale this zoom level corresponds to on a CSS-calibrated screen, as in 1:50. */
export const drawingScale = (view: Viewport): number => {
  const ratio = 96 / 25.4 / view.scale
  return ratio < 20 ? Math.round(ratio) : Math.round(ratio / 5) * 5
}
