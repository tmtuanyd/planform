import { readProject, writeProject, type ReadResult } from '../plan/projectFile.ts'
import type { Plan } from '../plan/schema.ts'

/** A decompressed plan larger than this is refused, so a small link cannot fill the memory. */
const MAX_BYTES = 8_000_000

async function transform(bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > MAX_BYTES) {
      await reader.cancel()
      throw new Error('too large')
    }
    chunks.push(value)
  }
  const result = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    result.set(chunk, offset)
    offset += chunk.length
  }
  return result
}

/** Packs a plan into URL-safe text. The whole plan travels in the link, so no server is needed. */
export async function writeShareCode(plan: Plan): Promise<string> {
  const compact = JSON.stringify(JSON.parse(writeProject(plan)))
  const packed = await transform(new TextEncoder().encode(compact), new CompressionStream('deflate-raw'))
  let binary = ''
  for (const byte of packed) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

export async function readShareCode(code: string): Promise<ReadResult> {
  try {
    const binary = atob(code.replaceAll('-', '+').replaceAll('_', '/'))
    const packed = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    const text = new TextDecoder().decode(await transform(packed, new DecompressionStream('deflate-raw')))
    return readProject(text)
  } catch {
    return { ok: false, reason: 'The link is incomplete or damaged.' }
  }
}
