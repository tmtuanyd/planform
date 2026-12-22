import type { ThreeEvent } from '@react-three/fiber'
import { useLayoutEffect, useRef } from 'react'
import { Color, type BufferGeometry, type InstancedMesh, type Material, type Matrix4 } from 'three'

interface Props {
  geometry: BufferGeometry
  material: Material
  matrices: readonly Matrix4[]
  /** One colour per instance, or null to leave the material as it is. */
  colors: readonly string[] | null
  castShadow: boolean
  onPointerDown?: (event: ThreeEvent<PointerEvent>) => void
  onClick?: (event: ThreeEvent<MouseEvent>) => void
}

/** Many copies of one geometry in a single draw call. */
export function Instanced({ geometry, material, matrices, colors, castShadow, onPointerDown, onClick }: Props) {
  const mesh = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const target = mesh.current
    if (!target) return
    matrices.forEach((matrix, i) => target.setMatrixAt(i, matrix))
    target.instanceMatrix.needsUpdate = true
    if (colors) {
      const color = new Color()
      colors.forEach((hex, i) => target.setColorAt(i, color.set(hex)))
      if (target.instanceColor) target.instanceColor.needsUpdate = true
    }
    // Picking and culling both use the bounds of all copies together.
    target.computeBoundingSphere()
    target.computeBoundingBox()
  }, [matrices, colors])
  return (
    <instancedMesh
      // The number of copies is fixed when the buffer is made, so a new count needs a new mesh.
      key={matrices.length}
      ref={mesh}
      args={[geometry, material, matrices.length]}
      castShadow={castShadow}
      receiveShadow
      onPointerDown={onPointerDown}
      onClick={onClick}
    />
  )
}
