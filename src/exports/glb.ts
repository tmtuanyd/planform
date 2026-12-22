import { Group, Mesh, MeshStandardMaterial, BoxGeometry } from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { entryOf, FINISHES } from '../catalogue/catalogue.ts'
import { FLOORS } from '../catalogue/surfaces.ts'
import type { Plan } from '../plan/schema.ts'
import { roomRegions, structureOf } from '../plan/structure.ts'
import { floorMaterial, textureSize } from '../view3d/floorTextures.ts'
import { furnitureParts } from '../view3d/furniture.ts'
import { barMatrix, itemMatrix } from '../view3d/matrices.ts'
import { MATERIALS } from '../view3d/materials.ts'
import { openingParts } from '../view3d/openingParts.ts'
import { flatGeometry, slabGeometry, WallMesher } from '../view3d/planGeometry.ts'

/**
 * A scene for other tools, in metres with y up. It uses plain meshes with names instead of the
 * instanced ones on screen, because many glTF viewers do not read the instancing extension.
 */
export function buildExportScene(plan: Plan): Group {
  const home = new Group()
  home.name = plan.name
  const { footprints, shells } = structureOf(plan)

  const walls = new Mesh(new WallMesher().build(plan, Infinity, '#efece4').geometry, new MeshStandardMaterial({ name: 'Paint', vertexColors: true, roughness: 0.92 }))
  walls.name = 'Walls'
  home.add(walls)

  const slab = new MeshStandardMaterial({ name: 'Slab', color: '#d5d0c5' })
  shells.forEach((shell, i) => {
    const mesh = new Mesh(slabGeometry(shell, 140), slab)
    mesh.name = `Slab ${i + 1}`
    home.add(mesh)
  })
  for (const { room, region } of roomRegions(plan)) {
    const mesh = new Mesh(flatGeometry(region.outline, region.holes, 0, 'up', textureSize(room.floor)), floorMaterial(room.floor))
    mesh.name = `${room.name} floor, ${FLOORS[room.floor].label}`
    home.add(mesh)
  }

  const box = new BoxGeometry(1, 1, 1)
  for (const opening of Object.values(plan.openings)) {
    const wall = footprints.get(opening.wallId)
    if (!wall) continue
    const group = new Group()
    group.name = `${opening.kind === 'door' ? 'Door' : 'Window'} ${opening.id}`
    for (const bar of openingParts(wall, opening)) {
      const mesh = new Mesh(box, MATERIALS[bar.material])
      mesh.applyMatrix4(barMatrix(bar))
      group.add(mesh)
    }
    home.add(group)
  }

  const finishes = new Map<string, MeshStandardMaterial>()
  const finishMaterial = (hex: string, label: string): MeshStandardMaterial => {
    const known = finishes.get(hex)
    if (known) return known
    const material = MATERIALS.finish.clone()
    material.name = label
    material.color.set(hex)
    finishes.set(hex, material)
    return material
  }
  for (const item of Object.values(plan.items)) {
    const group = new Group()
    group.name = `${entryOf(item.type).label} ${item.id}`
    group.applyMatrix4(itemMatrix(item))
    const finish = FINISHES[item.finish]
    for (const { material, geometry } of furnitureParts(item.type, item.width, item.depth)) {
      group.add(new Mesh(geometry, material === 'finish' ? finishMaterial(finish.hex, finish.label) : MATERIALS[material]))
    }
    home.add(group)
  }
  return home
}

export async function exportGlb(plan: Plan): Promise<ArrayBuffer> {
  const result = await new GLTFExporter().parseAsync(buildExportScene(plan), { binary: true })
  if (!(result instanceof ArrayBuffer)) throw new Error('The exporter returned JSON instead of a binary file')
  return result
}
