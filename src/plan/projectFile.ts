import { z } from 'zod'
import { draftOf } from './graphEdits.ts'
import { migrate } from './migrations.ts'
import { planSchema, type Plan } from './schema.ts'
import { settle } from './settle.ts'

export const FILE_VERSION = 2
const FORMAT = 'planform'

const envelope = z.object({ format: z.literal(FORMAT), version: z.int().positive(), plan: z.unknown() })

export type ReadResult = { ok: true; plan: Plan } | { ok: false; reason: string }

export function writeProject(plan: Plan): string {
  return JSON.stringify({ format: FORMAT, version: FILE_VERSION, plan }, null, 1)
}

/** Reads a project from outside the app. It never throws: the reason is meant for the user. */
export function readProject(text: string): ReadResult {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return { ok: false, reason: 'This file is not a Planform project: it is not valid JSON.' }
  }
  const file = envelope.safeParse(json)
  if (!file.success) return { ok: false, reason: 'This file is not a Planform project.' }
  if (file.data.version > FILE_VERSION) {
    return { ok: false, reason: `This project was saved by a newer version of Planform (format ${file.data.version}). Reload the page to update, then try again.` }
  }
  const result = planSchema.safeParse(migrate(file.data.plan, file.data.version, FILE_VERSION))
  if (!result.success) {
    const issue = result.error.issues[0]
    return { ok: false, reason: `This project is damaged: ${issue?.path.join(' › ') ?? 'plan'} ${issue?.message ?? 'is not valid'}.` }
  }
  // A file can be well formed and still break the rules between walls, openings and rooms.
  return { ok: true, plan: settle(result.data, draftOf(result.data)) }
}
