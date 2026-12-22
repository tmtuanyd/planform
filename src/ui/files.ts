import { readProject, writeProject } from '../plan/projectFile.ts'
import { useEditor } from '../store/editor.ts'
import { writeShareCode } from '../store/shareLink.ts'

const MAX_FILE_BYTES = 10_000_000

function download(content: BlobPart, type: string, extension: string): void {
  const name = useEditor.getState().history.plan.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase()
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([content], { type }))
  link.download = `${name || 'plan'}.${extension}`
  link.click()
  // The browser has taken its own reference by the next task.
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

export function exportProject(): void {
  download(writeProject(useEditor.getState().history.plan), 'application/json', 'planform.json')
}

export async function exportSheet(): Promise<void> {
  const { history, units, notify } = useEditor.getState()
  if (Object.keys(history.plan.walls).length === 0) return notify('problem', 'There is nothing to draw yet. Add some walls first.')
  const { drawSheet } = await import('../exports/planSheet.ts')
  download(drawSheet(history.plan, units), 'image/svg+xml', 'svg')
}

export async function exportModel(): Promise<void> {
  const { history, notify } = useEditor.getState()
  if (Object.keys(history.plan.walls).length === 0) return notify('problem', 'There is nothing to export yet. Add some walls first.')
  try {
    const { exportGlb } = await import('../exports/glb.ts')
    download(await exportGlb(history.plan), 'model/gltf-binary', 'glb')
  } catch (error) {
    console.error(error)
    notify('problem', 'The 3D model could not be written. Your plan is not affected.')
  }
}

export async function copyShareLink(): Promise<void> {
  const { history, notify } = useEditor.getState()
  const code = await writeShareCode(history.plan)
  const url = new URL(location.href)
  url.hash = `plan=${code}`
  try {
    await navigator.clipboard.writeText(url.href)
    notify('info', 'Link copied. It holds the whole plan, and nothing is stored on a server.')
  } catch {
    // No clipboard permission: put the link in the address bar, where it can be copied by hand.
    window.history.replaceState(null, '', url)
    notify('info', 'The share link is now in the address bar. Copy it from there.')
  }
}

export async function openProjectFile(file: File): Promise<void> {
  const { run, notify } = useEditor.getState()
  if (file.size > MAX_FILE_BYTES) return notify('problem', 'This file is too large to be a Planform project.')
  const result = readProject(await file.text())
  if (!result.ok) return notify('problem', result.reason)
  run({ type: 'replace', plan: result.plan })
  notify('info', `Opened “${result.plan.name}”. Undo returns to the previous plan.`)
}
