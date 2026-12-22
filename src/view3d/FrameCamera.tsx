import { useThree } from '@react-three/fiber'
import { useLayoutEffect } from 'react'
import { PerspectiveCamera, Vector3 } from 'three'
import type { Bounds } from '../geometry/polygon.ts'

/** From the south-east and well above: sun side facing the viewer, every room open to view. */
const DIRECTION = new Vector3(0.42, 1.12, 0.92).normalize()

/**
 * Moves the camera until the whole home just fits the canvas. It runs when a plan is opened or
 * the canvas changes shape, and leaves the camera alone while the user edits.
 */
export function FrameCamera({ bounds, height }: { bounds: Bounds; height: number }) {
  const size = useThree((state) => state.size)
  const getState = useThree((state) => state.get)
  const aspect = Math.round((size.width / size.height) * 4) / 4
  useLayoutEffect(() => {
    const { camera, invalidate } = getState()
    if (!(camera instanceof PerspectiveCamera)) return
    const centre = new Vector3((bounds.minX + bounds.maxX) / 2000, height / 2, (bounds.minY + bounds.maxY) / 2000)
    const corners = [bounds.minX, bounds.maxX].flatMap((x) => [bounds.minY, bounds.maxY].flatMap((y) => [0, height].map((z) => new Vector3(x / 1000, z, y / 1000))))
    camera.aspect = size.width / size.height
    camera.updateProjectionMatrix()
    const fits = (distance: number): boolean => {
      camera.position.copy(centre).addScaledVector(DIRECTION, distance)
      camera.lookAt(centre)
      camera.updateMatrixWorld()
      return corners.every((corner) => {
        const { x, y, z } = corner.clone().project(camera)
        return Math.abs(x) < 0.9 && Math.abs(y) < 0.9 && z < 1
      })
    }
    let [near, far] = [1, 400]
    for (let i = 0; i < 24; i++) {
      const middle = (near + far) / 2
      if (fits(middle)) far = middle
      else near = middle
    }
    fits(far)
    invalidate()
    // Bounds are read when a plan is opened, not followed: see the key where this is used.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aspect, getState])
  return null
}
