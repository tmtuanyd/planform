import { CanvasTexture, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from 'three'
import { FLOORS, type FloorId } from '../catalogue/surfaces.ts'

/**
 * Floor finishes painted on a canvas, so the app ships no image files. Each one tiles without
 * a seam and records how many metres it covers, which keeps boards and tiles at real size.
 */
interface Finish {
  /** Metres covered by one repeat. */
  size: number
  roughness: number
  paint: (draw: CanvasRenderingContext2D, pixels: number, random: () => number) => void
}

const PIXELS = 1024

/** A fixed sequence, so a floor looks the same on every load. */
function seededRandom(seed: number): () => number {
  let state = seed
  return () => {
    state = (state * 16807) % 2147483647
    return state / 2147483647
  }
}

function shade(hex: string, amount: number): string {
  const channel = (start: number) => Math.max(0, Math.min(255, Math.round(Number.parseInt(hex.slice(start, start + 2), 16) * (1 + amount))))
  return `rgb(${channel(1)} ${channel(3)} ${channel(5)})`
}

function plank(draw: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, hex: string, random: () => number): void {
  draw.save()
  draw.beginPath()
  draw.rect(x, y, w, h)
  draw.clip()
  draw.fillStyle = shade(hex, (random() - 0.5) * 0.16)
  draw.fillRect(x, y, w, h)
  // Grain runs along the longer side.
  const isWide = w > h
  const [long, short] = isWide ? [w, h] : [h, w]
  for (let i = 0; i < short / 5; i++) {
    const across = random() * short
    const drift = (random() - 0.5) * 7
    draw.strokeStyle = shade(hex, -0.12 - random() * 0.18)
    draw.globalAlpha = 0.1 + random() * 0.16
    draw.lineWidth = 0.6 + random() * 1.4
    draw.beginPath()
    if (isWide) {
      draw.moveTo(x, y + across)
      draw.bezierCurveTo(x + long * 0.3, y + across + drift, x + long * 0.7, y + across - drift, x + long, y + across)
    } else {
      draw.moveTo(x + across, y)
      draw.bezierCurveTo(x + across + drift, y + long * 0.3, x + across - drift, y + long * 0.7, x + across, y + long)
    }
    draw.stroke()
  }
  draw.globalAlpha = 0.5
  draw.strokeStyle = shade(hex, -0.45)
  draw.lineWidth = 1.6
  draw.strokeRect(x, y, w, h)
  draw.restore()
}

const boards = (hex: string, rows: number, gap = 0): Finish['paint'] => (draw, pixels, random) => {
  draw.fillStyle = shade(hex, -0.6)
  draw.fillRect(0, 0, pixels, pixels)
  const h = pixels / rows
  for (let row = 0; row < rows; row++) {
    const joint = Math.floor(random() * pixels)
    // Two copies of the row, so a board that crosses the edge continues on the other side.
    const saved = seededRandom(row * 97 + 13)
    plank(draw, joint, row * h + gap, pixels, h - 2 * gap, hex, saved)
    plank(draw, joint - pixels, row * h + gap, pixels, h - 2 * gap, hex, seededRandom(row * 97 + 13))
  }
}

const herringbone = (hex: string): Finish['paint'] => (draw, pixels) => {
  const ratio = 5
  const w = pixels / (2 * ratio)
  const l = w * ratio
  const wrap = [-pixels, 0, pixels]
  for (let i = 0; i < 2 * ratio; i++) {
    for (const dx of wrap) {
      for (const dy of wrap) {
        plank(draw, i * w + dx, i * w + dy, l, w, hex, seededRandom(i * 31 + 7))
        plank(draw, i * w + l + dx, i * w - l + w + dy, w, l, hex, seededRandom(i * 53 + 11))
      }
    }
  }
}

const tiles = (hex: string, columns: number, rows: number, grout: string, variation: number): Finish['paint'] => (draw, pixels, random) => {
  draw.fillStyle = grout
  draw.fillRect(0, 0, pixels, pixels)
  const [w, h] = [pixels / columns, pixels / rows]
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      draw.fillStyle = shade(hex, (random() - 0.5) * variation)
      draw.fillRect(column * w + 2, row * h + 2, w - 4, h - 4)
    }
  }
}

const speckle = (hex: string, count: number, radius: number, chips: readonly string[], alpha: number): Finish['paint'] => (draw, pixels, random) => {
  draw.fillStyle = hex
  draw.fillRect(0, 0, pixels, pixels)
  draw.globalAlpha = alpha
  for (let i = 0; i < count; i++) {
    const [x, y, r, turn] = [random() * pixels, random() * pixels, radius * (0.4 + random()), random() * Math.PI]
    draw.fillStyle = chips[Math.floor(random() * chips.length)] ?? hex
    for (const dx of [-pixels, 0, pixels]) {
      for (const dy of [-pixels, 0, pixels]) {
        if (x + dx < -2 * r || x + dx > pixels + 2 * r || y + dy < -2 * r || y + dy > pixels + 2 * r) continue
        draw.beginPath()
        draw.ellipse(x + dx, y + dy, r, r * 0.65, turn, 0, 2 * Math.PI)
        draw.fill()
      }
    }
  }
}

const FINISHES: Record<FloorId, Finish> = {
  oak: { size: 2, roughness: 0.55, paint: boards(FLOORS.oak.hex, 11) },
  walnut: { size: 2, roughness: 0.5, paint: boards(FLOORS.walnut.hex, 13) },
  herringbone: { size: 1.2, roughness: 0.5, paint: herringbone(FLOORS.herringbone.hex) },
  tile: { size: 1.2, roughness: 0.25, paint: tiles(FLOORS.tile.hex, 4, 4, '#c3c6c2', 0.03) },
  slate: { size: 1.2, roughness: 0.6, paint: tiles(FLOORS.slate.hex, 2, 4, '#555c5f', 0.16) },
  terrazzo: { size: 1.5, roughness: 0.35, paint: speckle(FLOORS.terrazzo.hex, 1500, 9, ['#b7a995', '#8f9a94', '#f5f1ea', '#a87963', '#c9bfae'], 0.8) },
  concrete: { size: 3, roughness: 0.8, paint: speckle(FLOORS.concrete.hex, 900, 60, ['#a9aaa6', '#c0c1bd', '#b0b1ad'], 0.09) },
  carpet: { size: 0.8, roughness: 1, paint: speckle(FLOORS.carpet.hex, 16000, 3, ['#b3ab9c', '#d2cabd', '#bbb3a5'], 0.5) },
  deck: { size: 1.4, roughness: 0.8, paint: boards(FLOORS.deck.hex, 10, 3) },
  grass: { size: 1.6, roughness: 1, paint: speckle(FLOORS.grass.hex, 14000, 5, ['#7f9a55', '#9db574', '#6f8a4b', '#a9bd7f'], 0.45) },
}

const materials = new Map<FloorId, MeshStandardMaterial>()

export const textureSize = (floor: FloorId): number => FINISHES[floor].size

/** Painted on first use: a plan usually needs two or three of the ten. */
export function floorMaterial(floor: FloorId): MeshStandardMaterial {
  const known = materials.get(floor)
  if (known) return known
  const { roughness, paint } = FINISHES[floor]
  const canvas = document.createElement('canvas')
  canvas.width = PIXELS
  canvas.height = PIXELS
  const draw = canvas.getContext('2d')
  if (draw) paint(draw, PIXELS, seededRandom(4711))
  const map = new CanvasTexture(canvas)
  map.wrapS = RepeatWrapping
  map.wrapT = RepeatWrapping
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 8
  const material = new MeshStandardMaterial({ map, roughness })
  materials.set(floor, material)
  return material
}
