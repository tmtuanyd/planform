import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { applyCommand } from './commands.ts'
import { readProject, writeProject } from './projectFile.ts'
import { DOOR, room, wallAt } from './testKit.ts'

const withDoor = () => applyCommand(room(), { type: 'addOpening', wallId: wallAt(room(), 3000, 0).id, offset: 3000, spec: DOOR })
const reasonFor = (text: string) => {
  const result = readProject(text)
  return result.ok ? 'accepted' : result.reason
}
/** The saved file with one value replaced. */
const tampered = (edit: (plan: Record<string, Record<string, Record<string, unknown>>>) => void) => {
  const file = JSON.parse(writeProject(withDoor()))
  edit(file.plan)
  return JSON.stringify(file)
}

describe('project files', () => {
  it('reads back exactly what it wrote', () => {
    const plan = withDoor()
    expect(readProject(writeProject(plan))).toEqual({ ok: true, plan })
  })

  it('refuses files that are not projects', () => {
    expect(reasonFor('PNG…')).toMatch(/not valid JSON/)
    expect(reasonFor('{"a":1}')).toMatch(/not a Planform project/)
    expect(reasonFor('null')).toMatch(/not a Planform project/)
  })

  it('refuses a newer format instead of dropping what it does not know', () => {
    expect(reasonFor('{"format":"planform","version":999,"plan":{}}')).toMatch(/newer version/)
  })

  it('opens a file saved in format 1', () => {
    // Written by the version of this code that used format 1, so it must not be regenerated.
    const result = readProject(readFileSync(new URL('./fixtures/format-1.planform.json', import.meta.url), 'utf8'))
    if (!result.ok) throw new Error(result.reason)
    expect(Object.values(result.plan.items)).toMatchObject([{ type: 'doubleBed', width: 1700, depth: 2120 }, { type: 'desk', width: 1400, depth: 700 }])
    expect(Object.values(result.plan.rooms)).toMatchObject([{ name: 'Bedroom', floor: 'carpet', paint: 'white' }, { name: 'Room 2', paint: 'white' }])
  })

  it('names the damaged part', () => {
    expect(reasonFor(tampered((plan) => { Object.assign(Object.values(plan.walls ?? {})[0] ?? {}, { a: 'n999' }) }))).toMatch(/corner that does not exist/)
    expect(reasonFor(tampered((plan) => { Object.assign(Object.values(plan.nodes ?? {})[0] ?? {}, { x: '12' }) }))).toMatch(/nodes › n\d+ › x/)
    expect(reasonFor(tampered((plan) => { Object.assign(Object.values(plan.openings ?? {})[0] ?? {}, { width: 1e9 }) }))).toMatch(/damaged/)
  })

  it('repairs a file whose walls cross without a shared corner', () => {
    const file = tampered((plan) => {
      Object.assign(plan.nodes ?? {}, { n90: { id: 'n90', x: 3000, y: -500 }, n91: { id: 'n91', x: 3000, y: 4500 } })
      Object.assign(plan.walls ?? {}, { w92: { id: 'w92', a: 'n90', b: 'n91', thickness: 100, height: 2600 } })
      Object.assign(plan, { nextId: 93 })
    })
    const result = readProject(file)
    expect(result.ok && Object.keys(result.plan.rooms)).toHaveLength(2)
  })
})
