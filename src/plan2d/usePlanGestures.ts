import { useEffect, useRef, type RefObject } from 'react'
import { snapPoint } from '../geometry/snap.ts'
import { distance, midpoint, type Point } from '../geometry/vec.ts'
import { isEntityId, isNodeId, isRoomId, isWallId, type EntityId } from '../plan/ids.ts'
import { dragCommand, ghostAt, openingCommandAt, placeGhost, placeRoom, placeWallCorner, rotationTowards, snapContext } from '../store/actions.ts'
import { clearDraft, useDraft } from '../store/draft.ts'
import { useEditor } from '../store/editor.ts'
import { panBy, toPlan, zoomAt, type Viewport } from './viewport.ts'

const SNAP_PIXELS = 12
const DRAG_PIXELS = 4

/** What the current pointer sequence is doing. */
type Gesture =
  | { kind: 'press'; id: EntityId | null; at: Point; canDrag: boolean }
  | { kind: 'pan'; last: Point }
  | { kind: 'drag'; id: EntityId; from: Point }
  | { kind: 'rotate'; id: EntityId }
  | { kind: 'room'; from: Point }
  | { kind: 'draw' }

interface Options {
  svg: RefObject<SVGSVGElement | null>
  viewport: Viewport
  setViewport: (update: (view: Viewport) => Viewport) => void
  /** Phones can move furniture and openings but not walls. */
  canEditWalls: boolean
}

function screenPoint(event: { clientX: number; clientY: number }, element: Element): Point {
  const box = element.getBoundingClientRect()
  return { x: event.clientX - box.left, y: event.clientY - box.top }
}

export function usePlanGestures({ svg, viewport, setViewport, canEditWalls }: Options) {
  const gesture = useRef<Gesture | null>(null)
  const pointers = useRef(new Map<number, Point>())
  const isSpaceHeld = useRef(false)

  const snapAt = (at: Point, isFree: boolean) => {
    const { history } = useEditor.getState()
    const { anchor } = useDraft.getState()
    if (isFree) return { point: at, kind: 'free' as const, guides: [] }
    return snapPoint(at, snapContext(history.plan, { anchor, tolerance: SNAP_PIXELS / viewport.scale, moving: [] }))
  }

  useEffect(() => {
    const element = svg.current
    if (!element) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const focus = screenPoint(event, element)
      // Trackpads send small or diagonal steps for scrolling; a mouse wheel sends large vertical ones.
      const isMouseWheel = event.deltaX === 0 && Math.abs(event.deltaY) >= 80
      if (event.ctrlKey || event.metaKey || isMouseWheel) {
        const step = event.ctrlKey && !isMouseWheel ? 0.01 : 0.0018
        setViewport((view) => zoomAt(view, focus, Math.exp(-event.deltaY * step)))
      } else setViewport((view) => panBy(view, -event.deltaX, -event.deltaY))
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.code === 'Space') isSpaceHeld.current = event.type === 'keydown'
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    return () => {
      element.removeEventListener('wheel', onWheel)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
    }
  }, [svg, setViewport])

  const onPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    const screen = screenPoint(event, event.currentTarget)
    const at = toPlan(viewport, screen)
    pointers.current.set(event.pointerId, screen)
    event.currentTarget.setPointerCapture(event.pointerId)
    const { tool, select } = useEditor.getState()

    if (pointers.current.size === 2) {
      // A second finger turns whatever was starting into a pinch.
      gesture.current = null
      useEditor.getState().setPreview(null)
      return
    }
    if (event.button === 1 || isSpaceHeld.current) {
      gesture.current = { kind: 'pan', last: screen }
      return
    }
    if (event.button !== 0) return

    switch (tool.kind) {
      case 'wall':
        useDraft.setState({ cursor: snapAt(at, event.altKey) })
        gesture.current = { kind: 'draw' }
        return
      case 'room': {
        const { point } = snapAt(at, event.altKey)
        useDraft.setState({ anchor: point, cursor: { point, kind: 'free', guides: [] } })
        gesture.current = { kind: 'room', from: point }
        return
      }
      case 'opening':
      case 'item':
        hoverTool(at)
        gesture.current = { kind: 'draw' }
        return
      case 'select': {
        const target = event.target instanceof Element ? event.target : null
        const rotateId = target?.closest('[data-rotate]')?.getAttribute('data-rotate')
        if (rotateId && isEntityId(rotateId)) {
          gesture.current = { kind: 'rotate', id: rotateId }
          return
        }
        const hit = target?.closest('[data-id]')?.getAttribute('data-id') ?? null
        const id = hit && isEntityId(hit) ? hit : null
        const canDrag = id !== null && !isRoomId(id) && (canEditWalls || !(isWallId(id) || isNodeId(id)))
        // Touch screens select first and drag second, so that a finger can pan over furniture.
        const isReady = event.pointerType !== 'touch' || useEditor.getState().selection === id
        if (canDrag && event.pointerType !== 'touch') select(id)
        gesture.current = { kind: 'press', id, at: screen, canDrag: canDrag && isReady }
      }
    }
  }

  const hoverTool = (at: Point) => {
    const { tool, setPreview, setGhost } = useEditor.getState()
    if (tool.kind === 'opening') setPreview(openingCommandAt(tool.spec, at, 500))
    if (tool.kind === 'item') setGhost(ghostAt(at))
  }

  const onPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const screen = screenPoint(event, event.currentTarget)
    const at = toPlan(viewport, screen)
    const { tool, setPreview } = useEditor.getState()

    const previous = pointers.current.get(event.pointerId)
    if (previous && pointers.current.size === 2) {
      const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1]
      if (other) {
        const before = midpoint(previous, other)
        const after = midpoint(screen, other)
        const factor = distance(screen, other) / Math.max(1, distance(previous, other))
        setViewport((view) => zoomAt(panBy(view, after.x - before.x, after.y - before.y), after, factor))
      }
      pointers.current.set(event.pointerId, screen)
      return
    }
    if (previous) pointers.current.set(event.pointerId, screen)

    const current = gesture.current
    if (current?.kind === 'press' && distance(current.at, screen) > DRAG_PIXELS) {
      gesture.current = current.canDrag && current.id ? { kind: 'drag', id: current.id, from: toPlan(viewport, current.at) } : { kind: 'pan', last: current.at }
    }

    const active = gesture.current
    switch (active?.kind) {
      case 'pan':
        setViewport((view) => panBy(view, screen.x - active.last.x, screen.y - active.last.y))
        gesture.current = { kind: 'pan', last: screen }
        return
      case 'drag':
        setPreview(dragCommand(active.id, active.from, at, event.altKey ? 0 : SNAP_PIXELS / viewport.scale))
        return
      case 'rotate': {
        const item = Object.values(useEditor.getState().history.plan.items).find((candidate) => candidate.id === active.id)
        if (item) setPreview({ type: 'updateItem', id: item.id, change: { rotation: rotationTowards(item, at, event.shiftKey) } })
        return
      }
      case 'room':
        useDraft.setState({ cursor: snapWithoutAnchor(at, event.altKey) })
        return
      case 'press':
        return
      case 'draw':
      case undefined:
        if (tool.kind === 'wall') useDraft.setState({ cursor: snapAt(at, event.altKey) })
        else if (tool.kind === 'room') useDraft.setState({ cursor: snapWithoutAnchor(at, event.altKey) })
        else hoverTool(at)
    }
  }

  /** The far corner of a rectangle follows the grid and other corners, not angles. */
  const snapWithoutAnchor = (at: Point, isFree: boolean) => {
    if (isFree) return { point: at, kind: 'free' as const, guides: [] }
    return snapPoint(at, snapContext(useEditor.getState().history.plan, { anchor: null, tolerance: SNAP_PIXELS / viewport.scale, moving: [] }))
  }

  const onPointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(event.pointerId)
    const active = gesture.current
    gesture.current = null
    const { tool, commitPreview, select } = useEditor.getState()
    switch (active?.kind) {
      case 'press':
        select(active.id)
        return
      case 'drag':
      case 'rotate':
        commitPreview()
        return
      case 'room': {
        const { cursor } = useDraft.getState()
        if (cursor) placeRoom(active.from, cursor.point)
        clearDraft()
        return
      }
      case 'draw': {
        const { cursor } = useDraft.getState()
        if (tool.kind === 'wall' && cursor) placeWallCorner(cursor)
        else if (tool.kind === 'opening') commitPreview()
        else if (tool.kind === 'item') placeGhost()
        return
      }
      case 'pan':
      case undefined:
    }
  }

  const onPointerCancel = (event: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(event.pointerId)
    gesture.current = null
    useEditor.getState().setPreview(null)
  }

  const onPointerLeave = () => {
    if (gesture.current) return
    const { tool, setPreview, setGhost } = useEditor.getState()
    if (tool.kind === 'opening') setPreview(null)
    if (tool.kind === 'item') setGhost(null)
  }

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onPointerLeave }
}
