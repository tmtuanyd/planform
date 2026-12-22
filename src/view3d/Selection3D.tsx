import { useMemo } from 'react'
import { BoxGeometry, EdgesGeometry, Matrix4, Quaternion, Vector3 } from 'three'
import { entryOf, FINISHES } from '../catalogue/catalogue.ts'
import type { Placement } from '../geometry/placement.ts'
import type { Point } from '../geometry/vec.ts'
import type { ItemType } from '../catalogue/catalogue.ts'
import { isItemId, isOpeningId, isRoomId, isWallId, type EntityId } from '../plan/ids.ts'
import type { Item, Plan } from '../plan/schema.ts'
import { roomRegions, structureOf } from '../plan/structure.ts'
import { furnitureParts } from './furniture.ts'
import { itemMatrix } from './matrices.ts'
import { flatGeometry } from './planGeometry.ts'
import { MATERIALS } from './materials.ts'
import type { ThreeEvent } from '@react-three/fiber'

const edges = new EdgesGeometry(new BoxGeometry(1, 1, 1))

interface OutlineBox {
  centre: Point
  angle: number
  length: number
  thickness: number
  low: number
  high: number
}

function selectionBox(plan: Plan, id: EntityId, cutHeight: number): OutlineBox | null {
  const { footprints } = structureOf(plan)
  if (isWallId(id)) {
    const wall = footprints.get(id)
    const height = plan.walls[id]?.height
    if (!wall || !height) return null
    return { centre: { x: (wall.a.x + wall.b.x) / 2, y: (wall.a.y + wall.b.y) / 2 }, angle: Math.atan2(wall.dir.y, wall.dir.x), length: wall.length, thickness: wall.thickness, low: 0, high: Math.min(height, cutHeight) }
  }
  if (isOpeningId(id)) {
    const opening = plan.openings[id]
    const wall = opening && footprints.get(opening.wallId)
    if (!opening || !wall) return null
    const low = opening.kind === 'window' ? opening.sill : 0
    if (low >= cutHeight) return null
    return {
      centre: { x: wall.a.x + wall.dir.x * opening.offset, y: wall.a.y + wall.dir.y * opening.offset },
      angle: Math.atan2(wall.dir.y, wall.dir.x),
      length: opening.width,
      thickness: wall.thickness + 40,
      low,
      high: Math.min(low + opening.height, cutHeight),
    }
  }
  if (isItemId(id)) {
    const item = plan.items[id]
    if (!item) return null
    const { elevation, height } = entryOf(item.type)
    return { centre: item, angle: (item.rotation * Math.PI) / 180, length: item.width + 30, thickness: item.depth + 30, low: elevation, high: elevation + height + 15 }
  }
  return null
}

const UP = new Vector3(0, 1, 0)

export function SelectionOutline({ plan, id, cutHeight, color }: { plan: Plan; id: EntityId; cutHeight: number; color: string }) {
  const box = selectionBox(plan, id, cutHeight)
  if (!box) return isRoomId(id) ? <RoomOutline plan={plan} id={id} color={color} /> : null
  const matrix = new Matrix4().compose(
    new Vector3(box.centre.x / 1000, (box.low + box.high) / 2000, box.centre.y / 1000),
    new Quaternion().setFromAxisAngle(UP, -box.angle),
    new Vector3(box.length / 1000, (box.high - box.low) / 1000, box.thickness / 1000),
  )
  return (
    <lineSegments geometry={edges} matrix={matrix} matrixAutoUpdate={false} renderOrder={5}>
      <lineBasicMaterial color={color} depthTest={false} transparent />
    </lineSegments>
  )
}

function RoomOutline({ plan, id, color }: { plan: Plan; id: EntityId; color: string }) {
  const region = roomRegions(plan).find(({ room }) => room.id === id)?.region
  const geometry = useMemo(() => region && flatGeometry(region.outline, region.holes, 6, 'up', 1), [region])
  if (!geometry) return null
  return (
    <mesh geometry={geometry}>
      <meshBasicMaterial color={color} transparent opacity={0.28} depthWrite={false} />
    </mesh>
  )
}

/** A knob in front of the selected piece. Dragging it round the piece turns it. */
export function RotateKnob({ item, color, onPress }: { item: Item; color: string; onPress: (event: ThreeEvent<PointerEvent>) => void }) {
  const reach = item.depth / 2000 + 0.42
  const angle = (item.rotation * Math.PI) / 180
  return (
    <group position={[item.x / 1000, 0.03, item.y / 1000]} rotation-y={-angle}>
      <mesh rotation-x={-Math.PI / 2} position-z={reach / 2} renderOrder={5}>
        <planeGeometry args={[0.018, reach]} />
        <meshBasicMaterial color={color} depthTest={false} transparent />
      </mesh>
      <mesh position-z={reach} renderOrder={6} onPointerDown={onPress}>
        <sphereGeometry args={[0.095, 24, 16]} />
        <meshBasicMaterial color={color} depthTest={false} transparent />
      </mesh>
      {/* A larger invisible target for fingers. */}
      <mesh position-z={reach} visible={false} onPointerDown={onPress}>
        <sphereGeometry args={[0.26, 8, 6]} />
      </mesh>
    </group>
  )
}

/** The piece about to be placed, standing where a click would put it. */
export function Ghost({ type, placement }: { type: ItemType; placement: Placement }) {
  const { width, depth } = entryOf(type)
  const matrix = itemMatrix({ ...placement, type })
  return (
    <group matrix={matrix} matrixAutoUpdate={false}>
      {furnitureParts(type, width, depth).map(({ material, geometry }) => (
        <mesh key={material} geometry={geometry} material={material === 'finish' ? undefined : MATERIALS[material]} raycast={() => null}>
          {material === 'finish' && <meshStandardMaterial color={FINISHES[entryOf(type).finish].hex} roughness={0.7} />}
        </mesh>
      ))}
    </group>
  )
}
