import { useFrame, useThree } from '@react-three/fiber'
import { N8AOPostPass } from 'n8ao'
import { EffectComposer, EffectPass, RenderPass, SMAAEffect, ToneMappingEffect, ToneMappingMode } from 'postprocessing'
import { useEffect, useMemo } from 'react'
import { Color, HalfFloatType } from 'three'

/**
 * Ambient occlusion: the soft darkening where walls, floors and furniture meet. Without it a
 * white room under even light has no visible corners.
 */
export function Effects({ radius, intensity }: { radius: number; intensity: number }) {
  const { gl, scene, camera, size } = useThree()
  const composer = useMemo(() => {
    const occlusion = new N8AOPostPass(scene, camera)
    occlusion.setQualityMode('Medium')
    occlusion.configuration.aoRadius = radius
    occlusion.configuration.distanceFalloff = 1
    occlusion.configuration.intensity = intensity
    // Occluded corners of a warm interior stay warm instead of turning grey.
    occlusion.configuration.color = new Color('#2a1a10')
    occlusion.configuration.gammaCorrection = false
    const chain = new EffectComposer(gl, { frameBufferType: HalfFloatType })
    chain.addPass(new RenderPass(scene, camera))
    chain.addPass(occlusion)
    chain.addPass(new EffectPass(camera, new SMAAEffect(), new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })))
    return chain
  }, [gl, scene, camera, radius, intensity])

  useEffect(() => composer.setSize(size.width, size.height), [composer, size])
  useEffect(() => () => composer.dispose(), [composer])
  // A positive priority takes over rendering from React Three Fiber.
  useFrame((_, delta) => composer.render(delta), 1)
  return null
}
