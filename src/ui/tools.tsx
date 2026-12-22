import { AppWindow, BrickWall, DoorOpen, MousePointer2, Sofa, SquareDashed } from 'lucide-react'
import type { ReactNode } from 'react'
import type { OpeningSpec } from '../plan/commands.ts'
import type { Tool } from '../store/editor.ts'

const door = (style: 'hinged' | 'double' | 'sliding' | 'open', width: number, height: number): OpeningSpec => ({ kind: 'door', style, width, height, hinge: 'start', swing: 'right' })

export const DOOR_PRESETS: readonly { label: string; spec: OpeningSpec }[] = [
  { label: 'Single door', spec: door('hinged', 850, 2100) },
  { label: 'Double door', spec: door('double', 1500, 2100) },
  { label: 'Sliding glass door', spec: door('sliding', 2400, 2250) },
  { label: 'Open doorway', spec: door('open', 1000, 2300) },
]

export const WINDOW_PRESETS: readonly { label: string; spec: OpeningSpec }[] = [
  { label: 'Standard window', spec: { kind: 'window', width: 1200, height: 1300, sill: 900 } },
  { label: 'Wide window', spec: { kind: 'window', width: 2200, height: 1500, sill: 700 } },
  { label: 'High window', spec: { kind: 'window', width: 900, height: 600, sill: 1500 } },
  { label: 'Full-height window', spec: { kind: 'window', width: 1200, height: 2200, sill: 50 } },
]

const firstSpec = (presets: typeof DOOR_PRESETS): OpeningSpec => presets[0]?.spec ?? door('hinged', 850, 2100)

export interface ToolButton {
  id: 'select' | 'wall' | 'room' | 'door' | 'window' | 'item'
  label: string
  key: string
  icon: ReactNode
  tool: Tool
}

export const TOOLS: readonly ToolButton[] = [
  { id: 'select', label: 'Select', key: 'V', icon: <MousePointer2 />, tool: { kind: 'select' } },
  { id: 'wall', label: 'Wall', key: 'W', icon: <BrickWall />, tool: { kind: 'wall' } },
  { id: 'room', label: 'Room', key: 'M', icon: <SquareDashed />, tool: { kind: 'room' } },
  { id: 'door', label: 'Door', key: 'D', icon: <DoorOpen />, tool: { kind: 'opening', spec: firstSpec(DOOR_PRESETS) } },
  { id: 'window', label: 'Window', key: 'O', icon: <AppWindow />, tool: { kind: 'opening', spec: firstSpec(WINDOW_PRESETS) } },
  { id: 'item', label: 'Furnish', key: 'F', icon: <Sofa />, tool: { kind: 'item', type: 'sofa' } },
]

export function buttonFor(tool: Tool): ToolButton['id'] {
  return tool.kind === 'opening' ? tool.spec.kind : tool.kind
}
