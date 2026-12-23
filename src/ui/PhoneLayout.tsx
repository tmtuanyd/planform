import { Box, ChevronUp, FileJson, Link, Moon, Ruler, Sofa, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useEditor } from '../store/editor.ts'
import { MenuDivider, MenuItem } from './controls.tsx'
import { copyShareLink, exportModel, exportProject, exportSheet } from './files.ts'
import { Logo, PlanName, PlansMenu, UndoRedo, ViewSwitch } from './Header.tsx'
import { Inspector } from './Inspector.tsx'
import { Catalogue } from './ToolPanel.tsx'

type Sheet = 'rooms' | 'furnish' | null

/**
 * The phone version is for looking, walking and small changes: names, finishes and furniture.
 * Walls need a pointer and a wide view, so the drawing tools are left out instead of squeezed in.
 */
export function PhoneLayout({ stage }: { stage: ReactNode }) {
  const [sheet, setSheet] = useState<Sheet>(null)
  const view = useEditor((state) => state.view)
  const selection = useEditor((state) => state.selection)
  const tool = useEditor((state) => state.tool)
  const theme = useEditor((state) => state.theme)
  const { select, setTool, setTheme, units, setUnits } = useEditor.getState()
  const isWalking = view === 'walk'
  const isPlacing = tool.kind === 'item'
  // Choosing a piece closes the catalogue, so the home is visible while placing it.
  const open: Sheet | 'selection' = isPlacing || isWalking ? null : selection ? 'selection' : sheet
  const close = () => {
    setSheet(null)
    select(null)
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-13 shrink-0 items-center gap-1 border-b border-line bg-surface pr-1 pl-3">
        <Logo />
        <PlanName />
        {!isWalking && <UndoRedo />}
        <div className="ml-auto">
          <PlansMenu>
            <MenuDivider />
            <MenuItem icon={<Link />} label="Copy share link" onSelect={() => void copyShareLink()} />
            <MenuItem icon={<Ruler />} label="Save drawing sheet, SVG" onSelect={() => void exportSheet()} />
            <MenuItem icon={<Box />} label="Save 3D model, GLB" onSelect={() => void exportModel()} />
            <MenuItem icon={<FileJson />} label="Save project file" onSelect={exportProject} />
            <MenuDivider />
            <MenuItem icon={<Moon />} label={theme === 'light' ? 'Use dark theme' : 'Use light theme'} onSelect={() => setTheme(theme === 'light' ? 'dark' : 'light')} />
            <MenuItem icon={<Ruler />} label={units === 'metric' ? 'Use feet and inches' : 'Use metres'} onSelect={() => setUnits(units === 'metric' ? 'imperial' : 'metric')} />
          </PlansMenu>
        </div>
      </header>

      <main className="relative min-h-0 flex-1">
        {stage}
        {isPlacing && (
          <div className="absolute inset-x-3 top-3 flex items-center justify-between rounded-lg bg-ink py-1.5 pr-1.5 pl-3.5 text-surface">
            Tap the floor to place it
            <button type="button" className="h-9 rounded-md px-3 font-semibold" onClick={() => setTool({ kind: 'select' })}>
              Cancel
            </button>
          </div>
        )}
      </main>

      {open && (
        <section aria-label="Details" className="animate-rise flex max-h-[46dvh] shrink-0 flex-col rounded-t-2xl border-t border-line bg-surface">
          {/* A row of its own, so it never covers the controls of the panel below. */}
          <div className="-mb-3 flex shrink-0 justify-end px-1 pt-1">
            <button type="button" aria-label="Close" className="grid size-11 place-items-center rounded-full text-soft" onClick={close}>
              <X className="size-5" />
            </button>
          </div>
          <div className="min-h-0 overflow-y-auto">{open === 'furnish' ? <Catalogue active={null} /> : <Inspector />}</div>
        </section>
      )}

      <nav aria-label="View" className="flex shrink-0 items-center gap-2 border-t border-line bg-surface px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] [&_label]:h-10">
        <div className="flex-1">
          <ViewSwitch isPhone />
        </div>
        {!isWalking && (
          <>
            <button type="button" aria-label="Add furniture" className="grid size-11 place-items-center rounded-lg border border-line" onClick={() => { select(null); setSheet('furnish') }}>
              <Sofa className="size-5 stroke-[1.75]" />
            </button>
            <button type="button" aria-label="Rooms and areas" className="grid size-11 place-items-center rounded-lg border border-line" onClick={() => { select(null); setSheet(open === 'rooms' ? null : 'rooms') }}>
              <ChevronUp className="size-5 stroke-[1.75]" />
            </button>
          </>
        )}
      </nav>
    </div>
  )
}
