import { useMemo } from 'react'
import { CanvasTexture, EquirectangularReflectionMapping, SRGBColorSpace } from 'three'

/** A plain sky with a hazy horizon and quiet ground, seen through the windows. */
export function Sky() {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 2
    canvas.height = 512
    const draw = canvas.getContext('2d')
    if (draw) {
      const gradient = draw.createLinearGradient(0, 0, 0, 512)
      gradient.addColorStop(0, '#5f97c9')
      gradient.addColorStop(0.36, '#a9cbe3')
      gradient.addColorStop(0.495, '#eaf0ee')
      gradient.addColorStop(0.505, '#a5b2a0')
      gradient.addColorStop(1, '#7d8c78')
      draw.fillStyle = gradient
      draw.fillRect(0, 0, 2, 512)
    }
    const map = new CanvasTexture(canvas)
    map.mapping = EquirectangularReflectionMapping
    map.colorSpace = SRGBColorSpace
    return map
  }, [])
  return <primitive object={texture} attach="background" />
}
