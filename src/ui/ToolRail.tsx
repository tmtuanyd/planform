import { useEditor } from '../store/editor.ts'
import { buttonFor, TOOLS } from './tools.tsx'

export function ToolRail() {
  const tool = useEditor((state) => state.tool)
  const view = useEditor((state) => state.view)
  const setTool = useEditor((state) => state.setTool)
  const active = buttonFor(tool)
  return (
    <nav aria-label="Tools" className="flex w-16 shrink-0 flex-col gap-0.5 border-r border-line bg-surface p-1.5">
      {TOOLS.map((button) => {
        const isUnavailable = view === 'model' && (button.id === 'wall' || button.id === 'room' || button.id === 'door' || button.id === 'window')
        const isActive = active === button.id
        return (
          <button
            key={button.id}
            type="button"
            aria-pressed={isActive}
            aria-keyshortcuts={button.key}
            disabled={isUnavailable}
            title={isUnavailable ? `${button.label}: switch to Plan or Split to draw` : `${button.label} (${button.key})`}
            onClick={() => setTool(button.tool)}
            className={`flex h-13 flex-col items-center justify-center gap-1 rounded-lg text-xs transition-colors duration-100 disabled:cursor-not-allowed disabled:opacity-35 [&_svg]:size-[18px] [&_svg]:stroke-[1.6] ${
              isActive ? 'bg-accent font-medium text-accent-ink' : 'text-soft enabled:hover:bg-hover enabled:hover:text-ink'
            }`}
          >
            {button.icon}
            {button.label}
          </button>
        )
      })}
    </nav>
  )
}
