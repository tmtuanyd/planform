import { create } from 'zustand'
import type { SnapResult } from '../geometry/snap.ts'
import type { Point } from '../geometry/vec.ts'

/** The wall or room being drawn. It is not part of the plan until a command commits it. */
interface DraftState {
  /** The corner already placed, or null before the first click. */
  anchor: Point | null
  cursor: SnapResult | null
  /** A length being typed, or null while the pointer decides. */
  typed: string | null
}

const IDLE: DraftState = { anchor: null, cursor: null, typed: null }

export const useDraft = create<DraftState>()(() => IDLE)
export const clearDraft = (): void => useDraft.setState(IDLE)
