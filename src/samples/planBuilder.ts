import { entryOf, type FinishId, type ItemType } from '../catalogue/catalogue.ts'
import type { FloorId, PaintId } from '../catalogue/surfaces.ts'
import { containsPoint } from '../geometry/polygon.ts'
import { distanceToSegment, projectOnLine, type Point } from '../geometry/vec.ts'
import { applyCommand, type Command, type OpeningSpec } from '../plan/commands.ts'
import { emptyPlan, type Door, type Plan } from '../plan/schema.ts'
import { structureOf } from '../plan/structure.ts'

type XY = readonly [x: number, y: number]

/**
 * Writes sample homes as a short script of real commands. The samples therefore go through the
 * same rules as anything a user draws, and a mistake in one fails its test.
 */
export class PlanBuilder {
  private plan: Plan

  constructor(name: string) {
    this.plan = emptyPlan(name)
  }

  private run(command: Command): this {
    const next = applyCommand(this.plan, command)
    if (next === this.plan) throw new Error(`Sample "${this.plan.name}": ${command.type} had no effect: ${JSON.stringify(command)}`)
    this.plan = next
    return this
  }

  walls(size: { thickness: number; height: number }, ...lines: XY[][]): this {
    const point = ([x, y]: XY): Point => ({ x, y })
    const segments = lines.flatMap((line) =>
      line.slice(1).flatMap((to, i): [Point, Point][] => {
        const from = line[i]
        return from ? [[point(from), point(to)]] : []
      }),
    )
    return this.run({ type: 'addWalls', segments, ...size })
  }

  /** Puts an opening on the wall that passes through the point. */
  private opening([x, y]: XY, spec: OpeningSpec): this {
    for (const wall of Object.values(this.plan.walls)) {
      const [a, b] = [this.plan.nodes[wall.a], this.plan.nodes[wall.b]]
      if (!a || !b || distanceToSegment({ x, y }, a, b) > 1) continue
      const offset = projectOnLine({ x, y }, a, b)?.along ?? 0
      return this.run({ type: 'addOpening', wallId: wall.id, offset, spec })
    }
    throw new Error(`Sample "${this.plan.name}": no wall at ${x}, ${y}`)
  }

  door(at: XY, width: number, options: Partial<Pick<Door, 'style' | 'hinge' | 'swing' | 'height'>> = {}): this {
    return this.opening(at, { kind: 'door', style: 'hinged', hinge: 'start', swing: 'right', height: 2100, ...options, width })
  }

  window(at: XY, width: number, height: number, sill: number): this {
    return this.opening(at, { kind: 'window', width, height, sill })
  }

  room([x, y]: XY, name: string, floor: FloorId, paint: PaintId): this {
    const region = structureOf(this.plan).rooms.find((r) => containsPoint(r.outline, { x, y }))
    const room = Object.values(this.plan.rooms).find((r) => region && containsPoint(region.outline, r.anchor))
    if (!room) throw new Error(`Sample "${this.plan.name}": no room at ${x}, ${y}`)
    return this.run({ type: 'updateRoom', id: room.id, change: { name, floor, paint } })
  }

  item(type: ItemType, [x, y]: XY, rotation: number, options: { width?: number; depth?: number; finish?: FinishId } = {}): this {
    const { width, depth, finish } = entryOf(type)
    return this.run({ type: 'addItem', item: { type, x, y, rotation, width, depth, finish, ...options } })
  }

  build(): Plan {
    return this.plan
  }
}
