import { describe, expect, it } from 'vitest'
import { SAMPLES } from '../samples/samples.ts'
import { readShareCode, writeShareCode } from './shareLink.ts'

describe('share links', () => {
  it('carry a whole furnished plan', async () => {
    const plan = SAMPLES[0].create()
    const code = await writeShareCode(plan)
    expect(code).toMatch(/^[\w-]+$/)
    expect(code.length).toBeLessThan(8000)
    expect(await readShareCode(code)).toEqual({ ok: true, plan })
  })

  it('report a cut or foreign link instead of failing', async () => {
    const code = await writeShareCode(SAMPLES[0].create())
    expect(await readShareCode(code.slice(0, 200))).toMatchObject({ ok: false })
    expect(await readShareCode('%%%')).toMatchObject({ ok: false })
    expect(await readShareCode('')).toMatchObject({ ok: false })
  })
})
