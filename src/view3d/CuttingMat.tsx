import { useEffect, useMemo } from 'react'
import { CanvasTexture, MeshStandardMaterial, RepeatWrapping, Shape, ShapeGeometry, SRGBColorSpace } from 'three'
import type { Bounds } from '../geometry/polygon.ts'

const COLORS = {
  light: { mat: '#34544b', line: '#7c9d92', fine: '#3c5e54' },
  dark: { mat: '#1b332d', line: '#3f6558', fine: '#223f37' },
}

/**
 * The model stands on a modelmaker's cutting mat. Its printed grid is one metre between bold
 * lines, so the ground doubles as a scale reference.
 */
export function CuttingMat({ bounds, theme }: { bounds: Bounds; theme: 'light' | 'dark' }) {
  const geometry = useMemo(() => {
    // Whole metres, so the printed grid meets the edge evenly.
    const [x0, z0] = [Math.floor(bounds.minX / 1000) - 2, Math.floor(bounds.minY / 1000) - 2]
    const [x1, z1] = [Math.ceil(bounds.maxX / 1000) + 2, Math.ceil(bounds.maxY / 1000) + 2]
    const r = 0.45
    const shape = new Shape()
    shape.moveTo(x0 + r, z0).lineTo(x1 - r, z0).quadraticCurveTo(x1, z0, x1, z0 + r).lineTo(x1, z1 - r).quadraticCurveTo(x1, z1, x1 - r, z1)
    shape.lineTo(x0 + r, z1).quadraticCurveTo(x0, z1, x0, z1 - r).lineTo(x0, z0 + r).quadraticCurveTo(x0, z0, x0 + r, z0)
    // The shape is drawn in x and z; turning it lays it flat, facing up after the flip.
    return new ShapeGeometry(shape, 8).rotateX(Math.PI / 2)
  }, [bounds.minX, bounds.minY, bounds.maxX, bounds.maxY])

  const material = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 512
    const draw = canvas.getContext('2d')
    const colors = COLORS[theme]
    if (draw) {
      draw.fillStyle = colors.mat
      draw.fillRect(0, 0, 512, 512)
      draw.fillStyle = colors.fine
      for (let i = 1; i < 5; i++) {
        draw.fillRect((i * 512) / 5 - 1, 0, 2, 512)
        draw.fillRect(0, (i * 512) / 5 - 1, 512, 2)
      }
      draw.fillStyle = colors.line
      draw.fillRect(0, 0, 3, 512)
      draw.fillRect(0, 0, 512, 3)
      draw.fillRect(509, 0, 3, 512)
      draw.fillRect(0, 509, 512, 3)
    }
    const map = new CanvasTexture(canvas)
    map.wrapS = RepeatWrapping
    map.wrapT = RepeatWrapping
    map.colorSpace = SRGBColorSpace
    map.anisotropy = 16
    return new MeshStandardMaterial({ map, roughness: 0.95, side: 2 })
  }, [theme])

  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(
    () => () => {
      material.map?.dispose()
      material.dispose()
    },
    [material],
  )
  return <mesh geometry={geometry} material={material} position-y={-0.15} receiveShadow />
}
