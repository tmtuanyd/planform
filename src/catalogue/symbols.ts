import type { ItemType } from './catalogue.ts'

/**
 * Plan symbols in mm, centred on the piece with its front towards +y. The editor and the
 * drawing export both render these, so the screen and the printed sheet always agree.
 */
export type SymbolShape =
  | { kind: 'rect'; x: number; y: number; width: number; height: number; radius: number }
  | { kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number }

const rect = (x: number, y: number, width: number, height: number, radius: number): SymbolShape => ({ kind: 'rect', x, y, width, height, radius })
const ellipse = (cx: number, cy: number, rx: number, ry: number): SymbolShape => ({ kind: 'ellipse', cx, cy, rx, ry })
const line = (x1: number, y1: number, x2: number, y2: number): SymbolShape => ({ kind: 'line', x1, y1, x2, y2 })

/** Lines that divide the width into equal parts of roughly `size`. */
function divisions(w: number, y1: number, y2: number, size: number): SymbolShape[] {
  const count = Math.max(1, Math.round(w / size))
  return Array.from({ length: count - 1 }, (_, i) => {
    const x = -w / 2 + ((i + 1) * w) / count
    return line(x, y1, x, y2)
  })
}

export function symbolFor(type: ItemType, w: number, d: number): SymbolShape[] {
  const l = -w / 2
  const t = -d / 2
  const outline = (radius: number) => rect(l, t, w, d, radius)
  switch (type) {
    case 'sofa': {
      const arm = 180
      const back = 230
      return [outline(90), rect(l + arm, t + back, w - 2 * arm, d - back, 50), ...divisions(w - 2 * arm, t + back, d / 2, 850)]
    }
    case 'cornerSofa': {
      const seat = 920
      return [
        rect(l, t, w, seat, 90),
        rect(l, t, seat, d, 90),
        rect(l + 230, t + 230, seat - 230, d - 230, 50),
        rect(l + seat, t + 230, w - seat - 180, seat - 230, 50),
      ]
    }
    case 'armchair':
      return [outline(120), rect(l + 150, t + 200, w - 300, d - 200, 60)]
    case 'coffeeTable':
      return [outline(40)]
    case 'sideTable':
    case 'roundTable':
      return [ellipse(0, 0, w / 2, d / 2)]
    case 'mediaUnit':
      return [outline(10), rect(l + w * 0.14, t + 60, w * 0.72, 60, 10)]
    case 'bookcase':
      return [outline(0), line(l, t + 40, w / 2, t + 40), ...divisions(w, t + 40, d / 2, 500)]
    case 'rug':
      return [outline(0), rect(l + 90, t + 90, w - 180, d - 180, 0)]
    case 'floorLamp':
    case 'pendant':
      return [ellipse(0, 0, w / 2, d / 2), ellipse(0, 0, w / 9, d / 9), line(l, 0, w / 2, 0), line(0, t, 0, d / 2)]
    case 'plant':
      return [
        ellipse(0, 0, w / 2, d / 2),
        ellipse(0, 0, w / 5, d / 5),
        ...[0, 1, 2, 3, 4].map((i) => {
          const angle = (i * 2 * Math.PI) / 5
          return line((Math.cos(angle) * w) / 5, (Math.sin(angle) * d) / 5, (Math.cos(angle) * w) / 2.1, (Math.sin(angle) * d) / 2.1)
        }),
      ]
    case 'diningTable':
    case 'desk':
      return [outline(20)]
    case 'diningChair':
      return [rect(l, t + 60, w, d - 60, 80), rect(l, t, w, 70, 30)]
    case 'barStool':
      return [ellipse(0, 0, w / 2, d / 2), ellipse(0, 0, w / 2.8, d / 2.8)]
    case 'doubleBed':
    case 'singleBed': {
      const pillows = type === 'doubleBed' ? 2 : 1
      const pillowWidth = (w - 100 * (pillows + 1)) / pillows
      return [
        outline(40),
        line(l, t + 90, w / 2, t + 90),
        ...Array.from({ length: pillows }, (_, i) => rect(l + 100 + i * (pillowWidth + 100), t + 160, pillowWidth, 380, 70)),
        line(l, t + 680, w / 2, t + 680),
        line(l, t + 860, w / 2, t + 680),
      ]
    }
    case 'nightstand':
      return [outline(10), ellipse(0, 0, 90, 90)]
    case 'wardrobe':
      return [outline(0), line(l + 40, 0, w / 2 - 40, 0), ...divisions(w, t, d / 2, 600)]
    case 'dresser':
      return [outline(0), line(l, d / 2 - 40, w / 2, d / 2 - 40), ...divisions(w, d / 2 - 40, d / 2, 600)]
    case 'baseUnit':
      return [outline(0), line(l, d / 2 - 40, w / 2, d / 2 - 40), ...divisions(w, d / 2 - 40, d / 2, 600)]
    case 'sinkUnit':
      return [outline(0), rect(-w * 0.32, t + 110, w * 0.64, d - 220, 50), ellipse(0, t + 60, 22, 22)]
    case 'hobUnit':
      return [
        outline(0),
        ...[-1, 1].flatMap((sx) => [-1, 1].map((sy) => ellipse(sx * w * 0.22, sy * d * 0.2, sy > 0 ? 95 : 75, sy > 0 ? 95 : 75))),
      ]
    case 'wallUnit':
      return [outline(0), line(l, t, w / 2, d / 2), line(l, d / 2, w / 2, t)]
    case 'fridge':
      return [outline(20), line(l, d / 2 - 60, w / 2, d / 2 - 60), line(l, t, w / 2, d / 2 - 60)]
    case 'island':
      return [outline(10), rect(l + 30, t + 30, w - 60, d - 60, 0)]
    case 'toilet':
      return [rect(l, t, w, 190, 20), ellipse(0, t + 190 + (d - 190) / 2 - 20, w / 2, (d - 190) / 2 + 20)]
    case 'basin':
      return [outline(10), ellipse(0, 20, Math.min(250, w * 0.32), d * 0.32), ellipse(0, t + 50, 20, 20)]
    case 'bath':
      return [outline(30), rect(l + 70, t + 70, w - 140, d - 140, 220), ellipse(l + 240, 0, 28, 28)]
    case 'shower':
      return [outline(0), line(l, t, w / 2, d / 2), line(l, d / 2, w / 2, t), ellipse(0, 0, 45, 45)]
    case 'washer':
      return [outline(20), ellipse(0, 20, w * 0.34, w * 0.34)]
    case 'officeChair':
      return [ellipse(0, 20, w / 2.3, d / 2.3), rect(l + 60, t, w - 120, 90, 40)]
  }
}
