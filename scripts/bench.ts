/**
 * Times what one pointer move costs on large plans: `npm run bench`.
 * Each figure is the median of repeated runs after a warm-up, in milliseconds.
 */
import { applyCommand, type Command } from '../src/plan/commands.ts'
import { labelObstacles, layoutRoomLabel } from '../src/plan/roomLabels.ts'
import { findConflicts } from '../src/plan/solids.ts'
import { roomRegions, structureOf } from '../src/plan/structure.ts'
import { WallMesher } from '../src/view3d/planGeometry.ts'
import { bigPlan } from './bigPlan.ts'

function median(run: () => void): string {
  const times: number[] = []
  const deadline = performance.now() + 1500
  for (let i = 0; i < 8 || (performance.now() < deadline && i < 500); i++) {
    const start = performance.now()
    run()
    if (i >= 3) times.push(performance.now() - start)
  }
  return (times.sort((p, q) => p - q)[times.length >> 1] ?? 0).toFixed(2)
}

const rows = [
  [5, 4],
  [10, 10],
  [20, 20],
].map(([columns = 0, rows = 0]) => {
  const plan = bigPlan(columns, rows)
  const nodes = Object.values(plan.nodes)
  const corner = nodes[nodes.length >> 1]
  if (!corner) throw new Error('The plan has no corners')
  let shift = 0
  const drag = (): Command => ({ type: 'moveCorners', moves: [{ id: corner.id, x: corner.x + 100 + (shift = (shift + 1) % 200), y: corner.y + 60 }] })
  const dragged = applyCommand(plan, drag())
  const obstacles = labelObstacles(plan)
  const mesher = new WallMesher()
  let isMoved = false
  return {
    rooms: Object.keys(plan.rooms).length,
    walls: Object.keys(plan.walls).length,
    items: Object.keys(plan.items).length,
    'move a corner': median(() => applyCommand(plan, drag())),
    'of which structure': median(() => structureOf({ nodes: plan.nodes, walls: { ...plan.walls } })),
    'overlap check': median(() => findConflicts(plan)),
    'room labels': median(() => {
      for (const { room, region } of roomRegions(plan)) layoutRoomLabel(room.name, ['14.0 m²'], region, 200, obstacles)
    }),
    'mesh, all walls': median(() => new WallMesher().build(plan, 2600, '#000000')),
    'mesh, after a move': median(() => {
      isMoved = !isMoved
      mesher.build(isMoved ? dragged : plan, 2600, '#000000')
    }),
  }
})
console.table(rows)
