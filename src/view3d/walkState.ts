import { isOutdoor } from '../catalogue/surfaces.ts'
import { findClearSpot, walk, type Blocker } from '../geometry/collision.ts'
import { clearance, type Polygon } from '../geometry/polygon.ts'
import type { Point } from '../geometry/vec.ts'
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

/** Starts at a free spot in the largest indoor room, looking towards its longest view. */
export function startWalk(plan: Plan, blockers: readonly Blocker[]): Walker {
  const rooms = roomRegions(plan).sort((p, q) => Number(isOutdoor(p.room.floor)) - Number(isOutdoor(q.room.floor)) || q.region.area - p.region.area)
  const region = rooms[0]?.region
  const position = (region && freeSpot(region.outline, region.holes, region.label, blockers)) ?? { x: 0, y: 0 }
  return new Walker(position, longestView(position, blockers), blockers)
}

/** The clear floor point nearest to `wanted`, searched in widening rings. */
function freeSpot(outline: Polygon, holes: readonly Polygon[], wanted: Point, blockers: readonly Blocker[]): Point | null {
  for (let ring = 0; ring <= 24; ring++) {
    const count = ring === 0 ? 1 : 12
    for (let i = 0; i < count; i++) {
      const angle = (i * 2 * Math.PI) / count
      const spot = { x: wanted.x + Math.cos(angle) * ring * 200, y: wanted.y + Math.sin(angle) * ring * 200 }
      const settled = findClearSpot(spot, RADIUS + 60, blockers)
      const isClear = settled !== null && Math.hypot(settled.x - spot.x, settled.y - spot.y) < 1
      if (isClear && clearance(outline, holes, spot) > RADIUS) return spot
    }
  }
  return null
}

function longestView(from: Point, blockers: readonly Blocker[]): number {
  let best = { heading: 0, reach: -1 }
  for (let i = 0; i < 24; i++) {
    const heading = (i * Math.PI) / 12
    const at = (reach: number): Point => ({ x: from.x + Math.sin(heading) * reach, y: from.y - Math.cos(heading) * reach })
    let reach = 0
    while (reach < 12_000 && !blockers.some((b) => clearance(b.polygon, [], at(reach)) > 0)) reach += 250
    if (reach > best.reach) best = { heading, reach }
  }
  return best.heading
}
