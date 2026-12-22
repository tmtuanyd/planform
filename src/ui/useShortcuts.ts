import { useEffect } from 'react'
import { duplicateSelection, flipSelection, nudgeSelection, placeWallCorner, removeSelection, rotateSelection, selectNext } from '../store/actions.ts'
import { clearDraft, useDraft } from '../store/draft.ts'
import { useEditor } from '../store/editor.ts'
import { gridStep } from '../geometry/units.ts'
import { TOOLS } from './tools.tsx'

const ARROWS: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

/** Moves the drawing cursor one grid step, so walls can be drawn without a pointer. */
function moveCursor(dx: number, dy: number): void {
  const { anchor, cursor } = useDraft.getState()
  const from = cursor?.point ?? anchor ?? { x: 0, y: 0 }
  const step = gridStep(useEditor.getState().units)
  useDraft.setState({ cursor: { point: { x: from.x + dx * step, y: from.y + dy * step }, kind: 'grid', guides: [] } })
}

function isTyping(target: EventTarget | null): boolean {
  if (target instanceof HTMLInputElement) return target.type !== 'radio' && target.type !== 'range' && target.type !== 'checkbox'
  return target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement
}

export function useShortcuts({ canEditWalls }: { canEditWalls: boolean }): void {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const { view, tool, undo, redo, setTool, select } = useEditor.getState()
      if (isTyping(event.target) || document.querySelector('[popover]:popover-open')) return
      const isCommand = event.metaKey || event.ctrlKey
      const key = event.key.toLowerCase()

      if (isCommand) {
        if (key === 'z') {
          event.preventDefault()
          if (event.shiftKey) redo()
          else undo()
        } else if (key === 'y') {
          event.preventDefault()
          redo()
        } else if (key === 'd' && view !== 'walk') {
          event.preventDefault()
          duplicateSelection()
        }
        return
      }
      // Walking uses the same letters and arrows to move.
      if (view === 'walk' || event.altKey) return

      const arrow = ARROWS[event.key]
      if (arrow) {
        // Radio groups and sliders need the arrows for themselves.
        if (event.target instanceof HTMLInputElement) return
        event.preventDefault()
        const reach = event.shiftKey ? 10 : 1
        if (tool.kind === 'wall') moveCursor(arrow[0] * reach, arrow[1] * reach)
        else nudgeSelection(arrow[0] * reach, arrow[1] * reach)
        return
      }
      switch (key) {
        case 'escape':
          if (tool.kind === 'wall' && useDraft.getState().anchor) clearDraft()
          else if (tool.kind !== 'select') setTool({ kind: 'select' })
          else select(null)
          return
        case 'enter': {
          const { cursor } = useDraft.getState()
          if (tool.kind === 'wall' && cursor && !(event.target instanceof HTMLButtonElement)) placeWallCorner(cursor)
          return
        }
        case 'delete':
        case 'backspace':
          removeSelection()
          return
        case 'r':
          rotateSelection(event.shiftKey ? -45 : 45)
          return
        case 'x':
          flipSelection()
          return
        case 'n':
          selectNext(event.shiftKey ? -1 : 1)
          return
      }
      const button = TOOLS.find((candidate) => candidate.key.toLowerCase() === key)
      const isDrawing = button?.id === 'wall' || button?.id === 'room' || button?.id === 'door' || button?.id === 'window'
      if (button && !(isDrawing && (view === 'model' || !canEditWalls))) setTool(button.tool)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [canEditWalls])
}
