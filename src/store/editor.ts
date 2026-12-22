import { create } from 'zustand'
import type { ItemType } from '../catalogue/catalogue.ts'
import type { Placement } from '../geometry/placement.ts'
import type { UnitSystem } from '../geometry/units.ts'
import { applyCommand, type Command, type OpeningSpec } from '../plan/commands.ts'
import { execute, executeMerged, redo, startHistory, undo, type History, type HistoryEntry } from '../plan/history.ts'
import { exists, type EntityId } from '../plan/ids.ts'
import type { Plan } from '../plan/schema.ts'

export type Tool =
  | { kind: 'select' }
  | { kind: 'wall' }
  | { kind: 'room' }
  | { kind: 'opening'; spec: OpeningSpec }
  | { kind: 'item'; type: ItemType }

export type View = 'plan' | 'split' | 'model' | 'walk'
export type Theme = 'light' | 'dark'

export interface Notice {
  id: number
  tone: 'info' | 'problem'
  text: string
}

interface EditorState {
  history: History
  /** Goes up each time another plan is opened, so the views know to frame it. */
  opened: number
  /** A drag in progress: the command it would run now, and the plan that would give. */
  preview: { command: Command; plan: Plan } | null
  selection: EntityId | null
  tool: Tool
  /** Where a new piece of furniture would land. Both views draw it. */
  ghost: Placement | null
  view: View
  wallShape: { thickness: number; height: number }
  /** Hour of the day, for the sun in the 3D view. */
  hour: number
  /** Whether the 3D view cuts the walls low to show the rooms. */
  isCutaway: boolean
  units: UnitSystem
  theme: Theme
  notice: Notice | null

  /** Runs a command. Commands with the same `mergeKey` in quick succession become one undo step. */
  run: (command: Command, mergeKey?: string) => void
  setPreview: (command: Command | null) => void
  commitPreview: () => void
  undo: () => void
  redo: () => void
  select: (id: EntityId | null) => void
  setTool: (tool: Tool) => void
  setGhost: (ghost: Placement | null) => void
  setView: (view: View) => void
  setWallShape: (shape: EditorState['wallShape']) => void
  setHour: (hour: number) => void
  setCutaway: (isCutaway: boolean) => void
  setUnits: (units: UnitSystem) => void
  setTheme: (theme: Theme) => void
  notify: (tone: Notice['tone'], text: string) => void
  dismissNotice: () => void
}

const MERGE_WINDOW = 1200
let lastMerge = { key: '', at: 0 }

export const useEditor = create<EditorState>()((set, get) => {
  const applyHistory = (history: History, step: HistoryEntry | undefined) =>
    set((state) => ({
      history,
      opened: state.opened + (step?.command.type === 'replace' ? 1 : 0),
      preview: null,
      selection: state.selection && exists(history.plan, state.selection) ? state.selection : null,
    }))

  return {
    // Replaced by startEditor() before the first render.
    history: startHistory({ name: 'Untitled plan', nodes: {}, walls: {}, openings: {}, rooms: {}, items: {}, nextId: 1 }),
    opened: 0,
    preview: null,
    selection: null,
    tool: { kind: 'select' },
    ghost: null,
    view: 'split',
    wallShape: { thickness: 100, height: 2600 },
    hour: 15,
    isCutaway: false,
    units: 'metric',
    theme: 'light',
    notice: null,

    run: (command, mergeKey) => {
      const { history } = get()
      const now = Date.now()
      const isContinuation = mergeKey !== undefined && lastMerge.key === mergeKey && now - lastMerge.at < MERGE_WINDOW
      lastMerge = { key: mergeKey ?? '', at: now }
      const next = isContinuation ? executeMerged(history, command) : execute(history, command)
      if (next === history) {
        const refusal = refusalText(command)
        if (refusal) get().notify('problem', refusal)
        set({ preview: null })
        return
      }
      applyHistory(next, next.past.at(-1))
      const lost = countLostOpenings(command, history.plan, next.plan)
      if (lost > 0) get().notify('info', `${lost === 1 ? 'A door or window no longer fits its wall and was' : `${lost} doors and windows no longer fit their walls and were`} removed.`)
    },
    setPreview: (command) => {
      const { plan } = get().history
      set({ preview: command ? { command, plan: applyCommand(plan, command) } : null })
    },
    commitPreview: () => {
      const { preview, run } = get()
      if (preview) run(preview.command)
    },
    undo: () => {
      lastMerge = { key: '', at: 0 }
      const { history } = get()
      applyHistory(undo(history), history.past.at(-1))
    },
    redo: () => {
      lastMerge = { key: '', at: 0 }
      const { history } = get()
      applyHistory(redo(history), history.future[0])
    },
    select: (selection) => set({ selection }),
    setTool: (tool) => set((state) => ({ tool, ghost: null, preview: null, selection: tool.kind === 'select' ? state.selection : null })),
    setGhost: (ghost) => set({ ghost }),
    setView: (view) =>
      set(({ tool, selection }) => {
        // Walls can only be drawn on the plan, and nothing can be edited while walking.
        const isUsable = view === 'plan' || view === 'split' || (view === 'model' && tool.kind !== 'wall' && tool.kind !== 'room')
        return { view, preview: null, ghost: null, tool: isUsable ? tool : { kind: 'select' }, selection: view === 'walk' ? null : selection }
      }),
    setWallShape: (wallShape) => set({ wallShape }),
    setHour: (hour) => set({ hour }),
    setCutaway: (isCutaway) => set({ isCutaway }),
    setUnits: (units) => set({ units }),
    setTheme: (theme) => set({ theme }),
    notify: (tone, text) => set({ notice: { id: Date.now(), tone, text } }),
    dismissNotice: () => set({ notice: null }),
  }
})

/** The plan to draw: the one a drag would produce, or the committed one. */
export const visiblePlan = (state: EditorState): Plan => state.preview?.plan ?? state.history.plan
export const usePlan = (): Plan => useEditor(visiblePlan)

function countLostOpenings(command: Command, before: Plan, after: Plan): number {
  if (command.type === 'remove' || command.type === 'replace') return 0
  return Object.keys(before.openings).filter((id) => !(id in after.openings)).length
}

function refusalText(command: Command): string | null {
  switch (command.type) {
    case 'addOpening':
    case 'moveOpening':
    case 'updateOpening':
      return 'There is not enough straight wall here for that opening.'
    default:
      return null
  }
}
