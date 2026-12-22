import { OrbitControls } from '@react-three/drei'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Plane, Raycaster, Vector2, Vector3 } from 'three'
import type { Bounds } from '../geometry/polygon.ts'
import type { Point } from '../geometry/vec.ts'
import { isItemId, type EntityId } from '../plan/ids.ts'
import type { ItemId } from '../plan/schema.ts'
import { dragCommand, ghostAt, placeGhost, rotationTowards } from '../store/actions.ts'
import { useEditor, usePlan } from '../store/editor.ts'
import { Floors, Furniture, Openings, Walls, type HomeEvents } from './Home.tsx'
import { Ghost, RotateKnob, SelectionOutline } from './Selection3D.tsx'

const CLICK_PIXELS = 5
const SNAP_MM = 80

type Drag = { kind: 'move'; id: ItemId; from: Point; height: number } | { kind: 'turn'; id: ItemId }

/** The model seen from outside: orbit, select, and move or turn furniture. */
export function EditScene({ bounds, cutHeight, accent, topColor }: { bounds: Bounds; cutHeight: number; accent: string; topColor: string }) {
  const plan = usePlan()
  const selection = useEditor((state) => state.selection)
  const tool = useEditor((state) => state.tool)
  const ghost = useEditor((state) => state.ghost)
  const { camera, gl } = useThree()
  // Orbiting pauses while a piece of furniture is being dragged.
  const [isDragging, setDragging] = useState(false)
  const drag = useRef<Drag | null>(null)

  /** Where the pointer's ray meets a horizontal plane, in plan millimetres. */
  const planPoint = useCallback(
    (event: PointerEvent, height: number): Point | null => {
      const box = gl.domElement.getBoundingClientRect()
      const pointer = new Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2)
      const raycaster = new Raycaster()
      raycaster.setFromCamera(pointer, camera)
      const hit = raycaster.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -height), new Vector3())
      return hit && { x: hit.x * 1000, y: hit.z * 1000 }
    },
    [camera, gl],
  )

  useEffect(() => {
    const canvas = gl.domElement
    let pressedAt: Point | null = null
    const onDown = (event: PointerEvent) => {
      pressedAt = { x: event.clientX, y: event.clientY }
      if (useEditor.getState().tool.kind !== 'item') return
      const at = planPoint(event, 0)
      if (at) useEditor.getState().setGhost(ghostAt(at))
    }
    const onMove = (event: PointerEvent) => {
      const active = drag.current
      const { tool: current, setGhost, setPreview, history } = useEditor.getState()
      if (active) {
        const at = planPoint(event, active.kind === 'move' ? active.height : 0)
        if (!at) return
        if (active.kind === 'move') setPreview(dragCommand(active.id, active.from, at, SNAP_MM))
        else {
          const item = history.plan.items[active.id]
          if (item) setPreview({ type: 'updateItem', id: active.id, change: { rotation: rotationTowards(item, at, event.shiftKey) } })
        }
      } else if (current.kind === 'item' && event.buttons === 0) {
        const at = planPoint(event, 0)
        setGhost(at && ghostAt(at))
      }
    }
    const onUp = (event: PointerEvent) => {
      const { tool: current, commitPreview } = useEditor.getState()
      const wasClick = pressedAt !== null && Math.hypot(event.clientX - pressedAt.x, event.clientY - pressedAt.y) < CLICK_PIXELS
      if (drag.current) commitPreview()
      else if (current.kind === 'item' && wasClick) placeGhost()
      drag.current = null
      pressedAt = null
      setDragging(false)
    }
    const onLeave = () => {
      if (!drag.current) useEditor.getState().setGhost(null)
    }
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointerleave', onLeave)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointerleave', onLeave)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  }, [gl, planPoint])

  const onPick = useCallback((id: EntityId, event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation()
    if (event.delta < CLICK_PIXELS) useEditor.getState().select(id)
  }, [])
  const events = useMemo<HomeEvents>(
    () => ({
      onPick,
      onPress: (id, event) => {
        event.stopPropagation()
        const isTouch = event.pointerType === 'touch'
        // On touch screens a finger on furniture still orbits, until the piece is selected.
        if (event.button !== 0 || !isItemId(id) || (isTouch && useEditor.getState().selection !== id)) return
        if (!isTouch) useEditor.getState().select(id)
        drag.current = { kind: 'move', id, from: { x: event.point.x * 1000, y: event.point.z * 1000 }, height: event.point.y }
        setDragging(true)
      },
    }),
    [onPick],
  )

  const isPlacing = tool.kind === 'item'
  const selectedItem = selection && isItemId(selection) ? plan.items[selection] : undefined
  const span = Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) / 1000

  return (
    <>
      <Walls plan={plan} cutHeight={cutHeight} topColor={topColor} onPick={isPlacing ? undefined : onPick} />
      <Floors plan={plan} onPick={isPlacing ? undefined : onPick} />
      <Openings plan={plan} cutHeight={cutHeight} onPick={isPlacing ? undefined : onPick} />
      <Furniture items={plan.items} events={isPlacing ? null : events} />
      {selection && <SelectionOutline plan={plan} id={selection} cutHeight={cutHeight} color={accent} />}
      {selectedItem && (
        <RotateKnob
          item={selectedItem}
          color={accent}
          onPress={(event) => {
            event.stopPropagation()
            drag.current = { kind: 'turn', id: selectedItem.id }
            setDragging(true)
          }}
        />
      )}
      {isPlacing && ghost && <Ghost type={tool.type} placement={ghost} />}
      <OrbitControls makeDefault enabled={!isDragging} enableDamping={false} maxPolarAngle={1.45} minDistance={2} maxDistance={span * 4 + 10} target={[(bounds.minX + bounds.maxX) / 2000, 0, (bounds.minY + bounds.maxY) / 2000]} />
    </>
  )
}
