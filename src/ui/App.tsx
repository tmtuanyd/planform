import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react'
import { useEditor } from '../store/editor.ts'
import { PlanCanvas } from '../plan2d/PlanCanvas.tsx'
import { Button } from './controls.tsx'
import { ErrorBoundary } from './ErrorBoundary.tsx'
import { Header } from './Header.tsx'
import { Inspector } from './Inspector.tsx'
import { PhoneLayout } from './PhoneLayout.tsx'
import { Toast } from './Toast.tsx'
import { ToolPanel } from './ToolPanel.tsx'
import { ToolRail } from './ToolRail.tsx'
import { useShortcuts } from './useShortcuts.ts'

// Three.js is most of the download. Loading it separately lets the plan appear first.
const ModelView = lazy(() => import('../view3d/ModelView.tsx'))

const phoneQuery = matchMedia('(max-width: 767px)')
const subscribePhone = (onChange: () => void) => {
  phoneQuery.addEventListener('change', onChange)
  return () => phoneQuery.removeEventListener('change', onChange)
}

function detectWebGl(): boolean {
  const context = document.createElement('canvas').getContext('webgl2')
  context?.getExtension('WEBGL_lose_context')?.loseContext()
  return context !== null
}

function Model() {
  const [hasWebGl] = useState(detectWebGl)
  if (!hasWebGl) {
    return (
      <Message title="3D needs WebGL 2">
        This browser has it turned off or does not support it. Drawing, furnishing and exporting the plan all work without it.
      </Message>
    )
  }
  return (
    <ErrorBoundary
      fallback={(retry) => (
        <Message title="The 3D view stopped">
          Your plan is safe and saved.
          <span className="mt-3 block">
            <Button onClick={retry}>Start 3D again</Button>
          </span>
        </Message>
      )}
    >
      <Suspense fallback={<Message title="Building the model">Loading the 3D view.</Message>}>
        <ModelView />
      </Suspense>
    </ErrorBoundary>
  )
}

function Message({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="grid h-full place-items-center bg-sunken p-8 text-center" role="status">
      <div className="max-w-72">
        <p className="text-base font-semibold">{title}</p>
        <div className="mt-1 text-soft">{children}</div>
      </div>
    </div>
  )
}

export function App() {
  const isPhone = useSyncExternalStore(subscribePhone, () => phoneQuery.matches)
  const theme = useEditor((state) => state.theme)
  const view = useEditor((state) => state.view)
  useShortcuts({ canEditWalls: !isPhone })
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  if (isPhone) {
    return (
      <>
        <PhoneLayout stage={view === 'plan' ? <PlanCanvas canEditWalls={false} /> : <Model />} />
        <Toast />
      </>
    )
  }
  const hasPlan = view === 'plan' || view === 'split'
  return (
    <div className="flex h-full flex-col">
      <Header />
      <div className="flex min-h-0 flex-1">
        {view !== 'walk' && <ToolRail />}
        <main className="relative flex min-w-0 flex-1">
          {view !== 'walk' && <ToolPanel />}
          {hasPlan && (
            <div className="min-w-0 flex-1">
              <PlanCanvas canEditWalls />
            </div>
          )}
          {view !== 'plan' && (
            <div className={`min-w-0 flex-1 ${hasPlan ? 'border-l border-line' : ''}`}>
              <Model />
            </div>
          )}
        </main>
        {view !== 'walk' && (
          <aside aria-label="Properties" className="w-68 shrink-0 overflow-y-auto border-l border-line bg-surface">
            <Inspector />
          </aside>
        )}
      </div>
      <Toast />
    </div>
  )
}
