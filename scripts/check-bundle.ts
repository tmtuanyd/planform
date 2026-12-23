/** Fails the build when a download grows past its budget. Sizes are gzip, in kB. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const DIST = join(import.meta.dirname, '..', 'dist')
const ASSETS = join(DIST, 'assets')

const sizeOf = (file: string): number => gzipSync(readFileSync(join(ASSETS, file))).length / 1000
const scripts = readdirSync(ASSETS).filter((file) => file.endsWith('.js'))
// Everything index.html names is fetched before the plan can appear. The rest loads on demand.
const page = readFileSync(join(DIST, 'index.html'), 'utf8')
const first = scripts.filter((file) => page.includes(file))
const total = (files: readonly string[]): number => files.reduce((sum, file) => sum + sizeOf(file), 0)

const budgets = [
  { name: 'JavaScript before the plan appears', size: total(first), limit: 150 },
  { name: 'All JavaScript, with the 3D view and exports', size: total(scripts), limit: 650 },
]
for (const { name, size, limit } of budgets) console.log(`${size > limit ? 'OVER' : 'ok  '} ${name}: ${size.toFixed(1)} of ${limit} kB`)
if (first.length === 0) throw new Error('No script of the build is named in index.html')
if (budgets.some(({ size, limit }) => size > limit)) process.exitCode = 1
