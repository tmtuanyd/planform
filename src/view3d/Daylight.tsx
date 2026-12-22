import { Environment, Lightformer } from '@react-three/drei'
import { useMemo } from 'react'
import { Color, Object3D } from 'three'
import type { Bounds } from '../geometry/polygon.ts'
import { sunPosition } from '../geometry/sun.ts'

/** Blends from warm low sun to neutral high sun. */
function sunColor(altitude: number): Color {
  const height = Math.min(1, Math.max(0, altitude / 0.7))
  return new Color('#ffb877').lerp(new Color('#fff4e4'), height)
}

/** Sun with shadows, soft sky light, and a small studio of soft boxes for reflections. */
export function Daylight({ hour, bounds, isInside, shadowSize }: { hour: number; bounds: Bounds; isInside: boolean; shadowSize: number }) {
  const { direction, altitude } = sunPosition(hour)
  const centre = [(bounds.minX + bounds.maxX) / 2000, 0, (bounds.minY + bounds.maxY) / 2000] as const
  const radius = Math.max(4, Math.hypot(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) / 2000 + 1.5)
  const target = useMemo(() => new Object3D(), [])
  const strength = Math.min(1, Math.max(0, (altitude + 0.05) / 0.35))
  const day = 0.35 + 0.65 * strength
  return (
    <>
      <primitive object={target} position={centre} />
      <directionalLight
        // The shadow frustum is set once per light, so a new plan size needs a new one.
        key={`${Math.round(radius)} ${shadowSize}`}
        target={target}
        position={[centre[0] + direction[0] * radius * 2, direction[1] * radius * 2, centre[2] + direction[2] * radius * 2]}
        color={sunColor(altitude)}
        intensity={(isInside ? 5.5 : 3.4) * strength}
        castShadow={strength > 0}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-radius={5}
        shadow-camera-left={-radius}
        shadow-camera-right={radius}
        shadow-camera-top={radius}
        shadow-camera-bottom={-radius}
        shadow-camera-near={0.1}
        shadow-camera-far={radius * 4}
      />
      <hemisphereLight args={['#e6eef5', '#c9b79f', (isInside ? 1.5 : 0.75) * day]} />
      <Environment frames={1} resolution={128} environmentIntensity={(isInside ? 0.75 : 0.5) * day}>
        <color attach="background" args={['#b9b7b0']} />
        <Lightformer form="rect" intensity={3.2} color="#fffaf0" position={[0, 8, 0]} rotation-x={Math.PI / 2} scale={[14, 14, 1]} />
        <Lightformer form="rect" intensity={2.2} color="#dfeaf5" position={[-9, 3, -4]} rotation-y={Math.PI / 2} scale={[10, 5, 1]} />
        <Lightformer form="rect" intensity={1.8} color="#ffe9cf" position={[9, 3, 4]} rotation-y={-Math.PI / 2} scale={[10, 5, 1]} />
      </Environment>
    </>
  )
}
