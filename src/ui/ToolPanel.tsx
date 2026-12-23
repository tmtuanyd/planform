import { Search } from 'lucide-react'
import { useState } from 'react'
import { CATALOGUE, CATEGORIES, entryOf, ITEM_TYPES, type ItemType } from '../catalogue/catalogue.ts'
import { symbolFor } from '../catalogue/symbols.ts'
import { formatSize } from '../geometry/units.ts'
import { LIMITS } from '../plan/schema.ts'
import { Shape } from '../plan2d/layers.tsx'
import { useEditor, type Tool } from '../store/editor.ts'
import { LengthField } from './controls.tsx'
import { DOOR_PRESETS, WINDOW_PRESETS } from './tools.tsx'

/** Options for the active tool. The select tool has none, so the panel is closed. */
export function ToolPanel() {
  const tool = useEditor((state) => state.tool)
  if (tool.kind === 'select') return null
  return (
    // Floats over the canvas. If it took space, picking a tool would shift the drawing.
    <aside aria-label="Tool options" className="animate-rise absolute top-3 left-3 z-10 flex max-h-[calc(100%-5.5rem)] w-60 flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-pop">
      <PanelContent tool={tool} />
    </aside>
  )
}

function PanelContent({ tool }: { tool: Exclude<Tool, { kind: 'select' }> }) {
  switch (tool.kind) {
    case 'wall':
      return (
        <WallOptions title="Draw walls">
          Click to place each corner. Type a length and press Enter for an exact wall. Esc finishes. Hold Alt to turn snapping off.
        </WallOptions>
      )
    case 'room':
      return <WallOptions title="Draw a room">Drag from one corner to the opposite one. Walls that touch are joined for you.</WallOptions>
    case 'opening':
      return <OpeningPresets presets={tool.spec.kind === 'door' ? DOOR_PRESETS : WINDOW_PRESETS} activeStyle={JSON.stringify(tool.spec)} kind={tool.spec.kind} />
    case 'item':
      return <Catalogue active={tool.type} />
  }
}

function WallOptions({ title, children }: { title: string; children: string }) {
  const shape = useEditor((state) => state.wallShape)
  const setWallShape = useEditor((state) => state.setWallShape)
  return (
    <div className="flex flex-col gap-3 p-3">
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="text-soft">{children}</p>
      <div className="flex gap-1.5">
        {[
          { label: 'Partition', thickness: 100 },
          { label: 'Outer', thickness: 200 },
          { label: 'Masonry', thickness: 300 },
        ].map((preset) => (
          <button
            key={preset.label}
            type="button"
            aria-pressed={shape.thickness === preset.thickness}
            className="flex flex-1 flex-col items-center gap-1.5 rounded-lg border border-line px-1 py-2 text-xs hover:border-line-strong aria-pressed:border-accent aria-pressed:bg-accent-wash"
            onClick={() => setWallShape({ ...shape, thickness: preset.thickness })}
          >
            <span className="flex h-3 w-full items-center">
              <span className="w-full bg-ink" style={{ height: preset.thickness / 25 }} />
            </span>
            {preset.label}
          </button>
        ))}
      </div>
      <LengthField label="Thickness" value={shape.thickness} range={LIMITS.thickness} onChange={(thickness) => setWallShape({ ...shape, thickness })} />
      <LengthField label="Height" value={shape.height} range={LIMITS.wallHeight} onChange={(height) => setWallShape({ ...shape, height })} />
    </div>
  )
}

function OpeningPresets({ presets, activeStyle, kind }: { presets: typeof DOOR_PRESETS; activeStyle: string; kind: 'door' | 'window' }) {
  const setTool = useEditor((state) => state.setTool)
  const units = useEditor((state) => state.units)
  return (
    <div className="flex flex-col gap-3 p-3">
      <h2 className="text-base font-semibold">{kind === 'door' ? 'Add a door' : 'Add a window'}</h2>
      <p className="text-soft">Point at a wall and click. {kind === 'door' ? 'It opens towards the side you point from.' : 'It stays attached when the wall moves.'}</p>
      <ul className="flex flex-col gap-1">
        {presets.map(({ label, spec }) => (
          <li key={label}>
            <button
              type="button"
              aria-pressed={JSON.stringify(spec) === activeStyle}
              className="flex w-full justify-between rounded-lg border border-line px-2.5 py-2 text-left hover:border-line-strong aria-pressed:border-accent aria-pressed:bg-accent-wash"
              onClick={() => setTool({ kind: 'opening', spec })}
            >
              <span className="font-medium">{label}</span>
              <span className="figures text-soft">{formatSize(spec.width, units)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function ItemThumbnail({ type }: { type: ItemType }) {
  const { width, depth } = entryOf(type)
  // Shared frame, so a stool still looks smaller than a bed without disappearing.
  const frame = Math.max(1300, width * 1.12, depth * 1.12)
  return (
    <svg viewBox={`${-frame / 2} ${-frame / 2} ${frame} ${frame}`} className="plan size-14" aria-hidden="true">
      <g className="item">
        {symbolFor(type, width, depth).map((shape, i) => (
          <Shape key={i} shape={shape} />
        ))}
      </g>
    </svg>
  )
}

export function Catalogue({ active }: { active: ItemType | null }) {
  const [query, setQuery] = useState('')
  const setTool = useEditor((state) => state.setTool)
  const matches = ITEM_TYPES.filter((type) => `${CATALOGUE[type].label} ${CATALOGUE[type].category}`.toLowerCase().includes(query.trim().toLowerCase()))
  return (
    <>
      <div className="border-b border-line p-3">
        <h2 className="text-base font-semibold">Furnish</h2>
        <p className="mt-1 text-soft">Pick a piece, then choose where it goes. It turns its back to the nearest wall.</p>
        <label className="mt-3 flex h-8 items-center gap-2 rounded-md border border-line px-2 focus-within:border-accent">
          <Search className="size-4 shrink-0 text-faint" aria-hidden="true" />
          <input type="search" aria-label="Search furniture" placeholder="Search furniture" className="w-full bg-transparent outline-none placeholder:text-faint" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
      </div>
      <div className="flex-1 overflow-y-auto p-3">
        {matches.length === 0 && <p className="text-soft">Nothing matches “{query}”. Try “table” or “bed”.</p>}
        {CATEGORIES.map((category) => {
          const types = matches.filter((type) => CATALOGUE[type].category === category)
          return (
            types.length > 0 && (
              <section key={category} className="mb-4">
                <h3 className="mb-1.5 font-semibold">{category}</h3>
                <ul className="grid grid-cols-2 gap-1.5">
                  {types.map((type) => (
                    <li key={type}>
                      <button
                        type="button"
                        aria-pressed={active === type}
                        className="flex h-full w-full flex-col items-center gap-1 rounded-lg border border-line bg-paper px-1 pt-2 pb-1.5 text-center text-xs text-soft transition-colors hover:border-line-strong hover:text-ink aria-pressed:border-accent aria-pressed:bg-accent-wash aria-pressed:text-ink"
                        onClick={() => setTool({ kind: 'item', type })}
                      >
                        <ItemThumbnail type={type} />
                        {CATALOGUE[type].label}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )
          )
        })}
      </div>
    </>
  )
}
