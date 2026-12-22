import type { ThreeEvent } from '@react-three/fiber'
import { memo, useEffect, useMemo, useState } from 'react'
import { BoxGeometry, DoubleSide, MeshStandardMaterial } from 'three'
import { FINISHES } from '../catalogue/catalogue.ts'
import { FLOORS, isOutdoor } from '../catalogue/surfaces.ts'
import type { EntityId } from '../plan/ids.ts'
import type { Plan } from '../plan/schema.ts'
import { doorsByWall, solidStretches, wallPoint } from '../plan/solids.ts'
import { roomRegions, structureOf } from '../plan/structure.ts'
import { furnitureParts } from './furniture.ts'
import { Instanced } from './Instanced.tsx'
import { barMatrix, itemMatrix } from './matrices.ts'
import { MATERIALS } from './materials.ts'
import { cutBars, openingParts } from './openingParts.ts'
import { floorMaterial, textureSize } from './floorTextures.ts'
import { flatGeometry, slabGeometry, wallAtFace, WallMesher } from './planGeometry.ts'

export interface HomeEvents {
  onPress: (id: EntityId, event: ThreeEvent<PointerEvent>) => void
  onPick: (id: EntityId, event: ThreeEvent<MouseEvent>) => void
}

const wallMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.92 })
const slabMaterial = new MeshStandardMaterial({ color: '#d5d0c5', roughness: 0.9 })
const ceilingMaterial = new MeshStandardMaterial({ color: '#fbfaf7', roughness: 1, shadowSide: DoubleSide, emissive: '#fff6ea', emissiveIntensity: 0.14 })
const unitBox = new BoxGeometry(1, 1, 1)

export const Walls = memo(function Walls({ plan, cutHeight, topColor, onPick }: { plan: Plan; cutHeight: number; topColor: string; onPick: HomeEvents['onPick'] | undefined }) {
  const [mesher] = useState(() => new WallMesher())
  const { nodes, walls, openings, rooms } = plan
  const { geometry, ranges } = useMemo(
    () => mesher.build(plan, cutHeight, topColor),
    // Furniture is part of the plan too, and moving it must not rebuild the walls.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mesher, nodes, walls, openings, rooms, cutHeight, topColor],
  )
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh
      geometry={geometry}
      material={wallMaterial}
      castShadow
      receiveShadow
      onClick={
        onPick &&
        ((event) => {
          const id = wallAtFace(ranges, event.faceIndex ?? -1)
          if (id) onPick(id, event)
        })
      }
    />
  )
})

export const Floors = memo(function Floors({ plan, onPick }: { plan: Plan; onPick: HomeEvents['onPick'] | undefined }) {
  const { shells } = structureOf(plan)
  const floors = useMemo(
    () => roomRegions(plan).map(({ room, region }) => ({ room, geometry: flatGeometry(region.outline, region.holes, 0, 'up', textureSize(room.floor)) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above: only rooms and walls matter here.
    [plan.rooms, plan.nodes, plan.walls],
  )
  const slabs = useMemo(() => shells.map((shell) => slabGeometry(shell, 140)), [shells])
  useEffect(() => () => floors.forEach(({ geometry }) => geometry.dispose()), [floors])
  useEffect(() => () => slabs.forEach((geometry) => geometry.dispose()), [slabs])
  return (
    <>
      {slabs.map((geometry) => (
        <mesh key={geometry.uuid} geometry={geometry} material={slabMaterial} castShadow receiveShadow />
      ))}
      {floors.map(({ room, geometry }) => (
        <mesh key={room.id} name={FLOORS[room.floor].label} geometry={geometry} material={floorMaterial(room.floor)} receiveShadow onClick={onPick && ((event) => onPick(room.id, event))} />
      ))}
    </>
  )
})

/** Ceilings are only shown while walking. From above they would hide the rooms. */
export const Ceilings = memo(function Ceilings({ plan }: { plan: Plan }) {
  const ceilings = useMemo(
    () =>
      roomRegions(plan)
        .filter(({ room }) => !isOutdoor(room.floor))
        .map(({ room, region }) => {
          const height = Math.max(...region.sides.map(({ wallId }) => plan.walls[wallId]?.height ?? 0))
          return { room, geometry: flatGeometry(region.outline, region.holes, height, 'down', 1) }
        }),
    [plan],
  )
  useEffect(() => () => ceilings.forEach(({ geometry }) => geometry.dispose()), [ceilings])
  return ceilings.map(({ room, geometry }) => <mesh key={room.id} geometry={geometry} material={ceilingMaterial} castShadow />)
})

/** All doors and windows of the home: one instanced box per material. */
export const Openings = memo(function Openings({ plan, cutHeight, onPick }: { plan: Plan; cutHeight: number; onPick: HomeEvents['onPick'] | undefined }) {
  const { openings, walls, nodes } = plan
  const groups = useMemo(() => {
    const { footprints } = structureOf({ nodes, walls })
    const bars = Object.values(openings).flatMap((opening) => {
      const wall = footprints.get(opening.wallId)
      return wall ? cutBars(openingParts(wall, opening), cutHeight).map((bar) => ({ id: opening.id, bar })) : []
    })
    return [...Map.groupBy(bars, ({ bar }) => bar.material)].map(([material, entries]) => ({
      material,
      ids: entries.map(({ id }) => id),
      matrices: entries.map(({ bar }) => barMatrix(bar)),
    }))
  }, [openings, nodes, walls, cutHeight])
  return groups.map(({ material, ids, matrices }) => (
    <Instanced
      key={material}
      geometry={unitBox}
      material={MATERIALS[material]}
      matrices={matrices}
      colors={null}
      castShadow={material !== 'glass'}
      onClick={
        onPick
          ? (event) => {
              const id = ids[event.instanceId ?? -1]
              if (id) onPick(id, event)
            }
          : undefined
      }
    />
  ))
})

/** Skirting boards along every wall between the doorways. Only worth drawing at eye level. */
export const Skirting = memo(function Skirting({ plan }: { plan: Plan }) {
  const matrices = useMemo(() => {
    const doors = doorsByWall(plan)
    return [...structureOf(plan).footprints].flatMap(([wallId, wall]) =>
      solidStretches(wall, doors.get(wallId) ?? []).map(([from, to]) =>
        barMatrix({ material: 'joinery', centre: wallPoint(wall, (from + to) / 2, 0), angle: Math.atan2(wall.dir.y, wall.dir.x), length: to - from, thickness: wall.thickness + 26, low: 0, high: 85 }),
      ),
    )
  }, [plan])
  return <Instanced geometry={unitBox} material={MATERIALS.joinery} matrices={matrices} colors={null} castShadow={false} />
})

/** Furniture grouped by type and size, so twelve equal chairs cost the same draw calls as one. */
export const Furniture = memo(function Furniture({ items, events }: { items: Plan['items']; events: HomeEvents | null }) {
  const groups = useMemo(
    () =>
      [...Map.groupBy(Object.values(items), (item) => `${item.type} ${item.width} ${item.depth}`)].map(([key, members]) => ({
        key,
        members,
        matrices: members.map(itemMatrix),
        colors: members.map((item) => FINISHES[item.finish].hex),
      })),
    [items],
  )
  return groups.flatMap(({ key, members, matrices, colors }) => {
    const [first] = members
    if (!first) return []
    const idOf = (event: { instanceId?: number }) => members[event.instanceId ?? -1]?.id
    return furnitureParts(first.type, first.width, first.depth).map(({ material, geometry }) => (
      <Instanced
        key={`${key} ${material}`}
        geometry={geometry}
        material={MATERIALS[material]}
        matrices={matrices}
        colors={material === 'finish' ? colors : null}
        castShadow={material !== 'glass' && first.type !== 'rug'}
        onPointerDown={
          events
            ? (event) => {
                const id = idOf(event)
                if (id) events.onPress(id, event)
              }
            : undefined
        }
        onClick={
          events
            ? (event) => {
                const id = idOf(event)
                if (id) events.onPick(id, event)
              }
            : undefined
        }
      />
    ))
  })
})
