import { Canvas } from '@react-three/fiber'
import { Layers, Sun } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ACESFilmicToneMapping, Color, NoToneMapping } from 'three'
import { boundsOf, type Bounds } from '../geometry/polygon.ts'
import type { Plan } from '../plan/schema.ts'
import { itemOutline, walkBlockers } from '../plan/solids.ts'
import { useEditor, type Theme } from '../store/editor.ts'
import { isPhone } from '../store/persistence.ts'
import { CuttingMat } from './CuttingMat.tsx'
import { Daylight } from './Daylight.tsx'
import { EditScene } from './EditScene.tsx'
import { Effects } from './Effects.tsx'
import { FrameCamera } from './FrameCamera.tsx'
import { Sky } from './Sky.tsx'
import { MiniMap, ThumbStick } from './WalkControls.tsx'
import { WalkScene } from './WalkScene.tsx'
import { startWalk } from './walkState.ts'

const CUT_HEIGHT = 1150

/**
 * Ambient occlusion costs a second full-screen pass. Phones skip it to save battery and heat,
 * and draw straight to the screen with built-in antialiasing and tone mapping.
 */
const hasEffects = !isPhone()
const canvasSettings = { antialias: !hasEffects, toneMapping: hasEffects ? NoToneMapping : ACESFilmicToneMapping }

/** Tone mapping in the effect chain darkens the backdrop too, so it starts from a brighter colour there. */
const backdrop = (onScreen: string, beforeToneMapping: [r: number, g: number, b: number]) => ({
  css: onScreen,
  scene: hasEffects ? new Color(...beforeToneMapping) : new Color(onScreen),
})

const LOOK = {
  light: { backdrop: backdrop('#ebeae5', [1.35, 1.32, 1.22]), accent: '#1f4fe0', top: '#2b3a36' },
  dark: { backdrop: backdrop('#20272a', [0.026, 0.032, 0.035]), accent: '#8fa9ff', top: '#18211f' },
} satisfies Record<Theme, object>

function sceneBounds(plan: Plan): Bounds {
  const bounds = boundsOf([...Object.values(plan.nodes), ...Object.values(plan.items).flatMap(itemOutline)])
  return bounds ?? { minX: 0, minY: 0, maxX: 8000, maxY: 6000 }
}

/** The 3D half of the editor, drawn from the same plan as the 2D half. */
export default function ModelView() {
  const isWalking = useEditor((state) => state.view === 'walk')
  // The frame of the scene follows committed plans, so it does not swim during a drag.
  const plan = useEditor((state) => state.history.plan)
  const bounds = useMemo(() => sceneBounds(plan), [plan])
  return isWalking ? <WalkView plan={plan} bounds={bounds} /> : <OrbitView bounds={bounds} />
}

function OrbitView({ bounds }: { bounds: Bounds }) {
  const theme = useEditor((state) => state.theme)
  const hour = useEditor((state) => state.hour)
  const isCutaway = useEditor((state) => state.isCutaway)
  const look = LOOK[theme]
  const opened = useEditor((state) => state.opened)
  return (
    <div className="relative h-full w-full" style={{ background: look.backdrop.css }}>
      <Canvas
        shadows="percentage"
        frameloop="demand"
        dpr={[1, 2]}
        camera={{ fov: 30, near: 0.5, far: 500 }}
        gl={canvasSettings}
        aria-label="3D model of the home. Drag to orbit, scroll to zoom."
        data-testid="model"
      >
        <color attach="background" args={[look.backdrop.scene]} />
        <Daylight hour={hour} bounds={bounds} isInside={false} shadowSize={2048} />
        <CuttingMat bounds={bounds} theme={theme} />
        <EditScene key={`scene ${opened}`} bounds={bounds} cutHeight={isCutaway ? CUT_HEIGHT : Infinity} accent={look.accent} topColor={look.top} />
        <FrameCamera key={`camera ${opened}`} bounds={bounds} height={2.6} />
        {hasEffects && <Effects radius={0.9} intensity={2.4} />}
      </Canvas>
      <div className="absolute right-3 bottom-3 flex flex-wrap items-center justify-end gap-2">
        <CutawayToggle />
        <DaylightSlider />
      </div>
    </div>
  )
}

function WalkView({ plan, bounds }: { plan: Plan; bounds: Bounds }) {
  const hour = useEditor((state) => state.hour)
  const theme = useEditor((state) => state.theme)
  const [walker] = useState(() => startWalk(plan, walkBlockers(plan)))
  const hasRooms = Object.keys(plan.rooms).length > 0
  return (
    <div className="relative h-full w-full touch-none" style={{ background: '#d7e2ea' }}>
      <Canvas shadows="percentage" dpr={[1, 1.75]} camera={{ fov: 60, near: 0.05, far: 120 }} gl={canvasSettings} data-testid="walk" aria-label="The home at eye height">
        <Sky />
        <Daylight hour={hour} bounds={bounds} isInside shadowSize={2048} />
        <CuttingMat bounds={bounds} theme={theme} />
        <WalkScene plan={plan} walker={walker} />
        {hasEffects && <Effects radius={0.7} intensity={2.6} />}
      </Canvas>
      <div className="absolute top-3 left-3">
        <MiniMap plan={plan} walker={walker} />
      </div>
      <p className="absolute bottom-4 left-1/2 hidden -translate-x-1/2 rounded-lg bg-surface px-3 py-1.5 whitespace-nowrap text-soft md:block">
        {hasRooms ? 'Walk with W A S D or the arrow keys. Drag to look around.' : 'There are no rooms to walk through yet. Close a loop of walls first.'}
      </p>
      <div className="absolute bottom-4 left-4 md:hidden">
        <ThumbStick walker={walker} />
      </div>
      <div className="absolute right-3 bottom-3 max-md:top-3 max-md:bottom-auto">
        <DaylightSlider />
      </div>
    </div>
  )
}

const clock = (hour: number) => `${Math.floor(hour)}:${String(Math.round((hour % 1) * 60)).padStart(2, '0')}`

function DaylightSlider() {
  const hour = useEditor((state) => state.hour)
  const setHour = useEditor((state) => state.setHour)
  return (
    <label className="flex h-9 items-center gap-2 rounded-lg border border-line bg-surface px-2.5" title="Time of day">
      <Sun className="size-4 stroke-[1.75] text-soft" aria-hidden="true" />
      <input type="range" aria-label="Time of day" aria-valuetext={clock(hour)} min={6} max={19} step={0.25} value={hour} className="w-24 accent-accent md:w-28" onChange={(event) => setHour(Number(event.target.value))} />
      <span className="figures w-9 text-right text-soft">{clock(hour)}</span>
    </label>
  )
}

function CutawayToggle() {
  const isCutaway = useEditor((state) => state.isCutaway)
  const setCutaway = useEditor((state) => state.setCutaway)
  return (
    <button
      type="button"
      aria-pressed={isCutaway}
      onClick={() => setCutaway(!isCutaway)}
      className="flex h-9 items-center gap-2 rounded-lg border border-line bg-surface px-3 font-medium hover:border-line-strong aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-accent-ink"
    >
      <Layers className="size-4 stroke-[1.75]" aria-hidden="true" />
      Low walls
    </button>
  )
}
