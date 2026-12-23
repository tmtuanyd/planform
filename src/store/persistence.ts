import { z } from 'zod'
import { create } from 'zustand'
import { startHistory } from '../plan/history.ts'
import { readProject, writeProject } from '../plan/projectFile.ts'
import type { Plan } from '../plan/schema.ts'
import { SAMPLES } from '../samples/samples.ts'
import { useEditor, type View } from './editor.ts'
import { readShareCode } from './shareLink.ts'

const PLAN_KEY = 'planform.plan'
const SETTINGS_KEY = 'planform.settings'
const SAVE_DELAY = 400

/** What the header says about autosave. `failed` means private mode or a full disk quota. */
export const useSaveState = create<{ status: 'saved' | 'saving' | 'failed' }>()(() => ({ status: 'saved' }))

const settingsSchema = z.object({
  units: z.enum(['metric', 'imperial']),
  theme: z.enum(['light', 'dark']),
})

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null // Storage is blocked. The editor still works, and the header will say so on save.
  }
}

function writeStorage(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}

function initialSettings() {
  let stored: unknown = null
  try {
    stored = JSON.parse(readStorage(SETTINGS_KEY) ?? 'null')
  } catch {
    // Unreadable settings fall back to the system preferences below.
  }
  const settings = settingsSchema.safeParse(stored)
  if (settings.success) return settings.data
  const isAmerican = navigator.language === 'en-US'
  return {
    units: isAmerican ? ('imperial' as const) : ('metric' as const),
    theme: matchMedia('(prefers-color-scheme: dark)').matches ? ('dark' as const) : ('light' as const),
  }
}

const VIEW_NAMES: Record<string, View> = { plan: 'plan', split: 'split', '3d': 'model', walk: 'walk' }
const viewName = (view: View) => Object.entries(VIEW_NAMES).find(([, value]) => value === view)?.[0] ?? 'split'

export const isPhone = (): boolean => matchMedia('(max-width: 767px)').matches

function initialView(): View {
  const asked = VIEW_NAMES[new URLSearchParams(location.search).get('view') ?? '']
  if (isPhone()) return asked === undefined || asked === 'split' ? 'model' : asked
  return asked ?? 'split'
}

/**
 * Chooses the first plan: the visitor's own saved one, else a sample. A shared plan or a sample
 * named in the address is then opened on top, so undo brings back what was there before.
 */
export async function startEditor(): Promise<void> {
  const saved = readStorage(PLAN_KEY)
  const restored = saved === null ? null : readProject(saved)
  const plan = restored?.ok ? restored.plan : SAMPLES[0].create()
  useEditor.setState({ history: startHistory(plan), view: initialView(), ...initialSettings() })
  if (restored && !restored.ok) {
    // Keep the unreadable text: the next autosave would otherwise destroy it.
    writeStorage(`${PLAN_KEY}.unreadable`, saved ?? '')
    useEditor.getState().notify('problem', `Your last plan could not be opened. ${restored.reason}`)
  }
  await openFromAddress()
  watchForChanges()
}

async function openFromAddress(): Promise<void> {
  const params = new URLSearchParams(location.hash.slice(1))
  const { run, notify } = useEditor.getState()
  const sample = SAMPLES.find((candidate) => candidate.id === params.get('sample'))
  const code = params.get('plan')
  if (code) {
    const shared = await readShareCode(code)
    if (shared.ok) {
      run({ type: 'replace', plan: shared.plan })
      notify('info', `Opened the shared plan “${shared.plan.name}”. Undo returns to your own plan.`)
    } else {
      notify('problem', `This share link could not be opened. ${shared.reason}`)
    }
  } else if (sample) {
    run({ type: 'replace', plan: sample.create() })
  }
  // The plan now lives in the editor. Leaving it in the address would reopen it on reload.
  if (code || sample) history.replaceState(null, '', location.pathname + location.search)
}

function watchForChanges(): void {
  let timer: number | undefined
  let hasWarned = false
  const save = (plan: Plan) => {
    clearTimeout(timer)
    timer = undefined
    const isSaved = writeStorage(PLAN_KEY, writeProject(plan))
    useSaveState.setState({ status: isSaved ? 'saved' : 'failed' })
    // Phones have no room for the status in the header, so everyone gets told once as well.
    if (!isSaved && !hasWarned) useEditor.getState().notify('problem', 'This plan is not being saved. Export a project file to keep your work.')
    hasWarned = !isSaved
  }
  useEditor.subscribe((state, previous) => {
    if (state.history.plan !== previous.history.plan) {
      useSaveState.setState({ status: 'saving' })
      clearTimeout(timer)
      timer = window.setTimeout(() => save(state.history.plan), SAVE_DELAY)
    }
    if (state.units !== previous.units || state.theme !== previous.theme) {
      writeStorage(SETTINGS_KEY, JSON.stringify({ units: state.units, theme: state.theme }))
    }
    if (state.view !== previous.view) {
      const url = new URL(location.href)
      url.searchParams.set('view', viewName(state.view))
      history.replaceState(null, '', url)
    }
  })
  // Closing the tab must not lose the last moments of work.
  window.addEventListener('pagehide', () => {
    if (timer !== undefined) save(useEditor.getState().history.plan)
  })
}
