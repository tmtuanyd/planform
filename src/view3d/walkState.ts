import { isOutdoor } from '../catalogue/surfaces.ts'
import { findClearSpot, walk, type Blocker } from '../geometry/collision.ts'
import { boundsOf, clearance, edgesOf, type Polygon } from '../geometry/polygon.ts'
import { cross, distance, sub, type Point } from '../geometry/vec.ts'
import type { Plan } from '../plan/schema.ts'
import { roomRegions } from '../plan/structure.ts'

/** Shoulder width of the walker. It passes a 70 cm door with a little to spare. */
const RADIUS = 230
const SPEED = 1900 // mm per second: an easy indoor pace.
const TURN_SPEED = 1.9
const LOOK_SPEED = 0.0042

/** What the keys ask for this frame, each from -1 to 1. */
export interface WalkInput {
  forward: number
  sideways: number
  turn: number
  isRunning: boolean
}

/**
 * The person walking through the home. It lives outside React because it changes every frame:
 * the camera, the mini map and the thumb stick all share this one object.
 */
export class Walker {
  position: Point
  /** Radians. Zero looks towards the top of the plan, and positive turns right. */
  heading: number
  pitch = -0.06
  private stick = { forward: 0, sideways: 0 }
  private readonly blockers: readonly Blocker[]

  constructor(position: Point, heading: number, blockers: readonly Blocker[]) {
    this.position = position
    this.heading = heading
    this.blockers = blockers
  }

  /** Turns the view with a drag. The scene follows the hand, as in a panorama. */
  look(dx: number, dy: number): void {
    this.heading -= dx * LOOK_SPEED
    this.pitch = Math.min(1.2, Math.max(-1.2, this.pitch + dy * LOOK_SPEED))
  }

  setStick(forward: number, sideways: number): void {
    this.stick = { forward, sideways }
  }

  /** Goes to a spot on the map, or the nearest free one. */
  jumpTo(at: Point): void {
    this.position = findClearSpot(at, RADIUS, this.blockers) ?? this.position
  }

  advance(seconds: number, input: WalkInput): void {
    this.heading += input.turn * TURN_SPEED * seconds
    const forward = input.forward + this.stick.forward
    const sideways = input.sideways + this.stick.sideways
    const size = Math.hypot(forward, sideways)
    if (size < 0.05) return
    // Walking diagonally must not be faster than walking straight.
    const reach = ((SPEED * (input.isRunning ? 2 : 1)) / Math.max(1, size)) * seconds
    const [sin, cos] = [Math.sin(this.heading), Math.cos(this.heading)]
    const step = { x: (sin * forward + cos * sideways) * reach, y: (-cos * forward + sin * sideways) * reach }
    this.position = walk(this.position, step, RADIUS, this.blockers)
  }
}

/** Starts in the largest indoor room, at the free spot that shows the most of it, facing a clear path. */
export function startWalk(plan: Plan, blockers: readonly Blocker[]): Walker {
  const rooms = roomRegions(plan).sort((p, q) => Number(isOutdoor(p.room.floor)) - Number(isOutdoor(q.room.floor)) || q.region.area - p.region.area)
  const region = rooms[0]?.region
  const view = region && bestView(region.outline, region.holes, blockers)
  return new Walker(view?.at ?? { x: 0, y: 0 }, view?.heading ?? 0, blockers)
}

const GRID = 450
const HEADINGS = 24
/** The first steps must be free, so that pressing forward does something. */
const CLEAR_AHEAD = 1200
/** Directions across the field of view, relative to the heading. */
const FAN = [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6]

function bestView(outline: Polygon, holes: readonly Polygon[], blockers: readonly Blocker[]): { at: Point; heading: number } | null {
  const bounds = boundsOf(outline)
  if (!bounds) return null
  const edges = [outline, ...holes].flatMap((ring) => [...edgesOf(ring)])
  let best: { at: Point; heading: number; score: number } | null = null
  for (let x = bounds.minX + GRID; x < bounds.maxX; x += GRID) {
    for (let y = bounds.minY + GRID; y < bounds.maxY; y += GRID) {
      const at = { x, y }
      const settled = clearance(outline, holes, at) > RADIUS ? findClearSpot(at, RADIUS + 60, blockers) : null
      if (!settled || distance(settled, at) > 1) continue
      for (let i = 0; i < HEADINGS; i++) {
        const heading = (i * 2 * Math.PI) / HEADINGS
        const ahead = { x: x + Math.sin(heading) * CLEAR_AHEAD, y: y - Math.cos(heading) * CLEAR_AHEAD }
        if (distance(walk(at, sub(ahead, at), RADIUS, blockers), ahead) > 1) continue
        const score = FAN.reduce((sum, offset) => sum + sightLine(at, heading + offset, edges), 0)
        if (!best || score > best.score) best = { at, heading, score }
      }
    }
  }
  return best
}

/** Distance to the wall in a direction, ignoring furniture. */
function sightLine(from: Point, heading: number, edges: readonly (readonly [Point, Point])[]): number {
  const dir = { x: Math.sin(heading), y: -Math.cos(heading) }
  let nearest = Infinity
  for (const [a, b] of edges) {
    const edge = sub(b, a)
    const facing = cross(dir, edge)
    if (Math.abs(facing) < 1e-9) continue
    const reach = cross(sub(a, from), edge) / facing
    const along = cross(sub(a, from), dir) / facing
    if (reach > 0 && along >= 0 && along <= 1) nearest = Math.min(nearest, reach)
  }
  return nearest
}
