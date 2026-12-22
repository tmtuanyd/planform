import { applyCommand, describeCommand, type Command } from './commands.ts'
import type { Plan } from './schema.ts'

export interface HistoryEntry {
  command: Command
  label: string
  before: Plan
  after: Plan
}

/**
 * Undo and redo over commands. Each entry keeps the plan on both sides of its command. That is
 * cheap, because plans are immutable and share every record a command did not touch, and it
 * means no command needs a hand-written inverse that could be wrong.
 */
export interface History {
  plan: Plan
  past: readonly HistoryEntry[]
  future: readonly HistoryEntry[]
}

const MAX_ENTRIES = 300

export const startHistory = (plan: Plan): History => ({ plan, past: [], future: [] })

export function execute(history: History, command: Command): History {
  const after = applyCommand(history.plan, command)
  if (after === history.plan) return history
  const entry = { command, label: describeCommand(command, history.plan), before: history.plan, after }
  return { plan: after, past: [...history.past, entry].slice(-MAX_ENTRIES), future: [] }
}

/**
 * Runs a command as a continuation of the previous one, so a slider or a held arrow key
 * becomes one undo step. The caller decides when two commands belong together.
 */
export function executeMerged(history: History, command: Command): History {
  const last = history.past.at(-1)
  if (!last) return execute(history, command)
  const after = applyCommand(history.plan, command)
  if (after === history.plan) return history
  return { plan: after, past: [...history.past.slice(0, -1), { ...last, command, after }], future: [] }
}

export function undo(history: History): History {
  const entry = history.past.at(-1)
  if (!entry) return history
  return { plan: entry.before, past: history.past.slice(0, -1), future: [entry, ...history.future] }
}

export function redo(history: History): History {
  const [entry, ...future] = history.future
  if (!entry) return history
  return { plan: entry.after, past: [...history.past, entry], future }
}
