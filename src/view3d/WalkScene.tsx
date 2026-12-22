import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import type { Plan } from '../plan/schema.ts'
import { Ceilings, Floors, Furniture, Openings, Skirting, Walls } from './Home.tsx'
import type { Walker } from './walkState.ts'

const EYE_HEIGHT = 1.6

/** Keys by physical position, so WASD works on any keyboard layout. */
const KEYS: Record<string, 'forward' | 'back' | 'left' | 'right' | 'turnLeft' | 'turnRight' | 'run'> = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  KeyD: 'right',
  ArrowLeft: 'turnLeft',
  KeyQ: 'turnLeft',
  ArrowRight: 'turnRight',
  KeyE: 'turnRight',
  ShiftLeft: 'run',
  ShiftRight: 'run',
}

/** The home at eye height. Dragging looks around; keys or the on-screen stick walk. */
export function WalkScene({ plan, walker }: { plan: Plan; walker: Walker }) {
  const { gl } = useThree()
  const held = useRef(new Set<string>())

  useEffect(() => {
    const canvas = gl.domElement
    const keys = held.current
    let last: { id: number; x: number; y: number } | null = null
    const onKey = (event: KeyboardEvent) => {
      const action = KEYS[event.code]
      if (!action || event.metaKey || event.ctrlKey || (event.target instanceof HTMLInputElement && event.target.type !== 'radio')) return
      event.preventDefault()
      if (event.type === 'keydown') keys.add(action)
      else keys.delete(action)
    }
    const release = () => keys.clear()
    const onDown = (event: PointerEvent) => {
      last = { id: event.pointerId, x: event.clientX, y: event.clientY }
      canvas.setPointerCapture(event.pointerId)
    }
    const onMove = (event: PointerEvent) => {
      if (last?.id !== event.pointerId) return
      walker.look(event.clientX - last.x, event.clientY - last.y)
      last = { id: event.pointerId, x: event.clientX, y: event.clientY }
    }
    const onUp = () => {
      last = null
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    window.addEventListener('blur', release)
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      window.removeEventListener('blur', release)
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
    }
  }, [gl, walker])

  useFrame(({ camera }, elapsed) => {
    const axis = (positive: string, negative: string) => Number(held.current.has(positive)) - Number(held.current.has(negative))
    // A tab that was hidden reports one huge step. Treat it as a pause.
    walker.advance(Math.min(elapsed, 0.1), {
      forward: axis('forward', 'back'),
      sideways: axis('right', 'left'),
      turn: axis('turnRight', 'turnLeft'),
      isRunning: held.current.has('run'),
    })
    camera.position.set(walker.position.x / 1000, EYE_HEIGHT, walker.position.y / 1000)
    camera.rotation.set(walker.pitch, -walker.heading, 0, 'YXZ')
  })

  return (
    <>
      <Walls plan={plan} cutHeight={Infinity} topColor="#f4f2ed" onPick={undefined} />
      <Floors plan={plan} onPick={undefined} />
      <Openings plan={plan} cutHeight={Infinity} onPick={undefined} />
      <Furniture items={plan.items} events={null} />
      <Ceilings plan={plan} />
      <Skirting plan={plan} />
    </>
  )
}
