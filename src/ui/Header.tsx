import { Box, ChevronDown, Columns2, Download, FileJson, FolderOpen, Footprints, House, Link, Moon, PencilRuler, Redo2, Ruler, Sun, Undo2 } from 'lucide-react'
import { useRef } from 'react'
import { SAMPLES } from '../samples/samples.ts'
import { useEditor, type View } from '../store/editor.ts'
import { useSaveState } from '../store/persistence.ts'
import { IconButton, Menu, MenuDivider, MenuItem, Segmented, type Choice } from './controls.tsx'
import { copyShareLink, exportModel, exportProject, exportSheet, openProjectFile } from './files.ts'

export function Logo() {
  // A floor plan corner with a door swing: the wall, the opening and the arc.
  return (
    <svg viewBox="0 0 24 24" className="size-6 shrink-0" aria-hidden="true">
      <path d="M3 3h18v18h-5" fill="none" stroke="currentColor" strokeWidth="3.4" />
      <path d="M3 1.3V12" fill="none" stroke="currentColor" strokeWidth="3.4" />
      <path d="M3 21a9 9 0 0 1 9-9H3Z" fill="var(--accent)" />
    </svg>
  )
}

const VIEWS: readonly Choice<View>[] = [
  { value: 'plan', label: 'Plan', icon: <PencilRuler /> },
  { value: 'split', label: 'Split', icon: <Columns2 /> },
  { value: 'model', label: '3D', icon: <Box /> },
  { value: 'walk', label: 'Walk', icon: <Footprints /> },
]

export function ViewSwitch({ isPhone }: { isPhone: boolean }) {
  const view = useEditor((state) => state.view)
  const setView = useEditor((state) => state.setView)
  return <Segmented label="View" choices={isPhone ? VIEWS.filter((choice) => choice.value !== 'split') : VIEWS} value={view} onChange={setView} />
}

export function PlansMenu({ children }: { children?: React.ReactNode }) {
  const run = useEditor((state) => state.run)
  const notify = useEditor((state) => state.notify)
  const picker = useRef<HTMLInputElement>(null)
  return (
    <>
      <Menu label="Plans" tone="quiet" trigger={<>Plans<ChevronDown /></>}>
        {SAMPLES.map((sample) => (
          <MenuItem
            key={sample.id}
            icon={<House />}
            label={sample.label}
            detail={sample.summary}
            onSelect={() => {
              run({ type: 'replace', plan: sample.create() })
              notify('info', `Opened ${sample.label}. Undo returns to the previous plan.`)
            }}
          />
        ))}
        <MenuDivider />
        <MenuItem icon={<FolderOpen />} label="Open project file" onSelect={() => picker.current?.click()} />
        {children}
      </Menu>
      <input
        ref={picker}
        type="file"
        accept=".json,application/json"
        hidden
        data-testid="project-input"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void openProjectFile(file)
        }}
      />
    </>
  )
}

export function ExportMenu() {
  return (
    <Menu label="Export" tone="primary" align="end" trigger={<><Download />Export</>}>
      <MenuItem icon={<Ruler />} label="Drawing sheet" detail="Dimensioned plan to scale, SVG" onSelect={() => void exportSheet()} />
      <MenuItem icon={<Box />} label="3D model" detail="Walls, floors and furniture, GLB" onSelect={() => void exportModel()} />
      <MenuItem icon={<FileJson />} label="Project file" detail="Everything, to open again later" onSelect={exportProject} />
      <MenuDivider />
      <MenuItem icon={<Link />} label="Copy share link" detail="The plan travels inside the link" onSelect={() => void copyShareLink()} />
    </Menu>
  )
}

export function UndoRedo() {
  const undoLabel = useEditor((state) => state.history.past.at(-1)?.label)
  const redoLabel = useEditor((state) => state.history.future[0]?.label)
  const undo = useEditor((state) => state.undo)
  const redo = useEditor((state) => state.redo)
  return (
    <div className="flex">
      <IconButton label={undoLabel ? `Undo ${undoLabel}` : 'Undo'} shortcut="⌘Z" disabled={!undoLabel} onClick={undo}>
        <Undo2 />
      </IconButton>
      <IconButton label={redoLabel ? `Redo ${redoLabel}` : 'Redo'} shortcut="⇧⌘Z" disabled={!redoLabel} onClick={redo}>
        <Redo2 />
      </IconButton>
    </div>
  )
}

export function PlanName() {
  const name = useEditor((state) => state.history.plan.name)
  const run = useEditor((state) => state.run)
  return (
    <input
      key={name}
      aria-label="Plan name"
      defaultValue={name}
      maxLength={60}
      size={Math.max(8, name.length)}
      className="h-8 max-w-56 min-w-0 truncate rounded-md border border-transparent bg-transparent px-2 font-semibold hover:border-line focus:bg-surface max-md:h-10 max-md:flex-1"
      onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
      onBlur={(event) => {
        const next = event.target.value.trim()
        if (next === '') event.target.value = name
        else if (next !== name) run({ type: 'rename', name: next })
      }}
    />
  )
}

export function ThemeToggle() {
  const theme = useEditor((state) => state.theme)
  const setTheme = useEditor((state) => state.setTheme)
  return (
    <IconButton label={theme === 'light' ? 'Use dark theme' : 'Use light theme'} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
      {theme === 'light' ? <Moon /> : <Sun />}
    </IconButton>
  )
}

function SaveStatus() {
  const status = useSaveState((state) => state.status)
  if (status === 'failed') return <span className="px-2 font-medium text-warn">Not saved. Export a project file to keep your work.</span>
  return <span className="px-2 text-faint max-lg:hidden">{status === 'saving' ? 'Saving' : 'Saved in this browser'}</span>
}

export function Header() {
  return (
    <header className="flex h-12 shrink-0 items-center gap-1 border-b border-line bg-surface px-3">
      <Logo />
      <h1 className="mr-1 ml-1 text-base font-bold tracking-tight max-lg:sr-only">Planform</h1>
      <PlansMenu />
      <span className="mx-1 h-5 w-px bg-line" />
      <PlanName />
      <UndoRedo />
      <SaveStatus />
      <div className="flex flex-1 justify-end gap-1.5">
        <ViewSwitch isPhone={false} />
        <ThemeToggle />
        <ExportMenu />
      </div>
    </header>
  )
}
