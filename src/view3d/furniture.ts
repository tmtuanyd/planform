import { BoxGeometry, CylinderGeometry, IcosahedronGeometry, SphereGeometry, TorusGeometry, type BufferGeometry } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { entryOf, type ItemType } from '../catalogue/catalogue.ts'
import type { MaterialId } from './materials.ts'

/** One mesh of a piece of furniture. A whole piece is one geometry per material. */
export interface FurniturePart {
  material: MaterialId
  geometry: BufferGeometry
}

type XYZ = readonly [x: number, y: number, z: number]

/**
 * Collects simple solids and merges them by material. Sizes are in metres; `at` is the centre
 * of the bottom face, with the piece's back towards -z and its front towards +z.
 */
class Kit {
  private readonly solids = new Map<MaterialId, BufferGeometry[]>()

  add(material: MaterialId, geometry: BufferGeometry): this {
    const plain = geometry.index ? geometry.toNonIndexed() : geometry
    // Nothing here is textured, and dropping UVs lets any two solids merge.
    plain.deleteAttribute('uv')
    this.solids.set(material, [...(this.solids.get(material) ?? []), plain])
    return this
  }

  box(material: MaterialId, [w, h, d]: XYZ, [x, y, z]: XYZ, radius = 0): this {
    const r = Math.min(radius, w / 2.01, h / 2.01, d / 2.01)
    const geometry = r > 0 ? new RoundedBoxGeometry(w, h, d, 2, r) : new BoxGeometry(w, h, d)
    return this.add(material, geometry.translate(x, y + h / 2, z))
  }

  rod(material: MaterialId, radius: number, height: number, [x, y, z]: XYZ, topRadius = radius, sides = 20): this {
    return this.add(material, new CylinderGeometry(topRadius, radius, height, sides).translate(x, y + height / 2, z))
  }

  /** Four legs set in from the corners of a w × d rectangle. */
  legs(material: MaterialId, w: number, d: number, height: number, thickness: number, inset: number): this {
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) this.box(material, [thickness, height, thickness], [sx * (w / 2 - inset), 0, sz * (d / 2 - inset)])
    }
    return this
  }

  build(): FurniturePart[] {
    return [...this.solids].map(([material, solids]) => {
      const geometry = mergeGeometries(solids)
      for (const solid of solids) solid.dispose()
      return { material, geometry }
    })
  }
}

/** Splits a width into equal modules of roughly `size` and calls back with each centre. */
function modules(width: number, size: number, place: (x: number, moduleWidth: number) => void): void {
  const count = Math.max(1, Math.round(width / size))
  for (let i = 0; i < count; i++) place(-width / 2 + ((i + 0.5) * width) / count, width / count)
}

function cabinet(kit: Kit, w: number, d: number, low: number, high: number, doorWidth: number, handles: 'top' | 'bottom' | 'side'): void {
  kit.box('finish', [w, high - low, d - 0.02], [0, low, -0.01])
  modules(w, doorWidth, (x, m) => {
    kit.box('finish', [m - 0.006, high - low - 0.006, 0.02], [x, low + 0.003, d / 2 - 0.01], 0.003)
    if (handles === 'side') kit.box('iron', [0.012, 0.18, 0.02], [x + m / 2 - 0.05, (low + high) / 2 - 0.09, d / 2 + 0.008])
    else kit.box('iron', [Math.min(0.16, m * 0.4), 0.012, 0.02], [x, handles === 'top' ? high - 0.06 : low + 0.05, d / 2 + 0.008])
  })
}

function upholstery(kit: Kit, w: number, d: number, seatWidth: number): void {
  const arm = Math.min(0.17, w * 0.17)
  const inner = w - 2 * arm
  kit.legs('leg', w, d, 0.12, 0.045, 0.09)
  kit.box('finish', [w, 0.2, d], [0, 0.12, 0], 0.04)
  kit.box('finish', [w, 0.66, 0.2], [0, 0.14, -d / 2 + 0.1], 0.07)
  for (const side of [-1, 1]) kit.box('finish', [arm, 0.46, d], [side * (w / 2 - arm / 2), 0.14, 0], 0.06)
  modules(inner, seatWidth, (x, m) => {
    kit.box('finish', [m - 0.01, 0.16, d - 0.24], [x, 0.31, 0.1], 0.05)
    kit.box('finish', [m - 0.02, 0.36, 0.16], [x, 0.44, -d / 2 + 0.27], 0.07)
  })
}

function worktopUnit(kit: Kit, w: number, d: number): void {
  kit.box('iron', [w, 0.1, d - 0.08], [0, 0, -0.03])
  cabinet(kit, w, d - 0.02, 0.1, 0.86, 0.6, 'top')
  kit.box('stone', [w, 0.04, d], [0, 0.86, 0])
}

function bed(kit: Kit, w: number, d: number, pillows: number): void {
  kit.legs('leg', w, d, 0.12, 0.06, 0.08)
  kit.box('finish', [w, 1, 0.09], [0, 0, -d / 2 + 0.045], 0.03)
  kit.box('finish', [w, 0.2, d - 0.09], [0, 0.12, 0.045], 0.03)
  kit.box('linen', [w - 0.08, 0.22, d - 0.15], [0, 0.3, 0.04], 0.07)
  modules(w - 0.12, (w - 0.12) / pillows, (x, m) => kit.box('linen', [m - 0.06, 0.14, 0.4], [x, 0.49, -d / 2 + 0.33], 0.065))
  // The cover hangs a little over the sides.
  kit.box('finish', [w - 0.02, 0.19, d * 0.58], [0, 0.35, d * 0.21 - 0.03], 0.05)
  kit.box('linen', [w - 0.015, 0.2, 0.24], [0, 0.347, -d * 0.1], 0.05)
}

const BOOKS = ['bookRed', 'bookBlue', 'bookCream', 'linen', 'finish'] as const

function build(type: ItemType, w: number, h: number, d: number): FurniturePart[] {
  const kit = new Kit()
  switch (type) {
    case 'sofa':
      upholstery(kit, w, d, 0.85)
      break
    case 'armchair':
      upholstery(kit, w, d, 0.6)
      break
    case 'cornerSofa': {
      const seat = 0.92
      const chaise = -w / 2 + seat / 2
      kit.box('finish', [w, 0.2, seat], [0, 0.1, -d / 2 + seat / 2], 0.04)
      kit.box('finish', [seat, 0.2, d], [chaise, 0.1, 0], 0.04)
      kit.box('finish', [w, 0.68, 0.2], [0, 0.12, -d / 2 + 0.1], 0.07)
      kit.box('finish', [0.2, 0.68, d], [-w / 2 + 0.1, 0.12, 0], 0.07)
      kit.box('finish', [0.17, 0.46, seat], [w / 2 - 0.085, 0.12, -d / 2 + seat / 2], 0.06)
      kit.box('finish', [seat - 0.22, 0.16, d - 0.24], [chaise + 0.1, 0.29, 0.1], 0.05)
      const rest = w - seat - 0.18
      const start = -w / 2 + seat
      for (let i = 0; i < 2; i++) {
        const x = start + (i + 0.5) * (rest / 2)
        kit.box('finish', [rest / 2 - 0.01, 0.16, seat - 0.24], [x, 0.29, -d / 2 + seat / 2 + 0.1], 0.05)
        kit.box('finish', [rest / 2 - 0.03, 0.36, 0.16], [x, 0.42, -d / 2 + 0.27], 0.07)
      }
      kit.box('linen', [0.42, 0.36, 0.15], [start + 0.25, 0.44, -d / 2 + 0.4], 0.07)
      kit.box('linen', [0.15, 0.36, 0.42], [-w / 2 + 0.3, 0.44, d / 2 - 0.4], 0.07)
      break
    }
    case 'coffeeTable':
      kit.box('finish', [w, 0.035, d], [0, h - 0.035, 0], 0.012).box('finish', [w - 0.14, 0.02, d - 0.14], [0, 0.14, 0]).legs('iron', w, d, h - 0.035, 0.03, 0.06)
      kit.box('bookCream', [0.26, 0.03, 0.19], [w * 0.18, h, 0.02]).box('bookBlue', [0.22, 0.025, 0.16], [w * 0.18, h + 0.03, 0.02])
      break
    case 'sideTable':
      kit.rod('finish', w / 2, 0.03, [0, h - 0.03, 0], w / 2, 36).rod('iron', 0.018, h - 0.03, [0, 0, 0]).rod('iron', w * 0.34, 0.015, [0, 0, 0], w * 0.34, 36)
      break
    case 'mediaUnit': {
      const screen = Math.min(w * 0.72, 1.45)
      kit.legs('iron', w, d, 0.12, 0.03, 0.08)
      cabinet(kit, w, d, 0.12, 0.48, 0.6, 'top')
      kit.box('screen', [screen, screen * 0.5625, 0.035], [0, 0.55, -d / 2 + 0.12], 0.01).box('iron', [screen * 0.4, 0.07, 0.16], [0, 0.48, -d / 2 + 0.13])
      break
    }
    case 'bookcase': {
      const board = 0.025
      for (const side of [-1, 1]) kit.box('finish', [board, h, d], [side * (w / 2 - board / 2), 0, 0])
      kit.box('finish', [w, h, 0.012], [0, 0, -d / 2 + 0.006])
      const shelves = 5
      const gap = (h - board) / shelves
      for (let i = 0; i <= shelves; i++) kit.box('finish', [w, board, d], [0, i * gap, 0])
      // A fixed pattern of books, so every bookcase of the same size is the same geometry.
      for (let shelf = 0; shelf < shelves; shelf++) {
        let x = -w / 2 + 0.05
        for (let i = 0; x < w / 2 - 0.1; i++) {
          const seed = (shelf * 7 + i * 5) % 11
          if (seed === 3 || seed === 8) {
            x += 0.13
            continue
          }
          const thickness = 0.022 + (seed % 4) * 0.009
          kit.box(BOOKS[(shelf + i) % 4] ?? 'linen', [thickness, gap * (0.58 + (seed % 5) * 0.06), d * 0.62], [x + thickness / 2, shelf * gap + board, 0.01])
          x += thickness + 0.003
        }
      }
      break
    }
    case 'rug':
      kit.box('finish', [w, h, d], [0, 0, 0]).box('linen', [w - 0.18, 0.002, d - 0.18], [0, h, 0]).box('finish', [w - 0.24, 0.003, d - 0.24], [0, h, 0])
      break
    case 'floorLamp':
      kit.rod('finish', 0.14, 0.025, [0, 0, 0], 0.14, 32).rod('finish', 0.011, h - 0.3, [0, 0.02, 0]).rod('shade', w / 2, 0.3, [0, h - 0.3, 0], w * 0.36, 32)
      break
    case 'plant': {
      kit.rod('finish', w * 0.24, 0.34, [0, 0, 0], w * 0.32, 28).rod('soil', w * 0.29, 0.01, [0, 0.335, 0], w * 0.29, 28).rod('leg', 0.018, 0.4, [0, 0.33, 0])
      const leaves: XYZ[] = [[0, 1.02, 0], [0.13, 0.86, 0.06], [-0.13, 0.84, -0.05], [0.02, 0.8, -0.14], [-0.05, 0.76, 0.14], [0.1, 0.66, -0.1], [-0.12, 0.64, 0.09]]
      for (const [i, [x, y, z]] of leaves.entries()) {
        const r = 0.12 + (i % 3) * 0.018
        kit.add('leaf', new IcosahedronGeometry(r, 1).scale(1, 1.25, 1).translate(x, y, z))
      }
      break
    }
    case 'diningTable':
      kit.box('finish', [w, 0.04, d], [0, h - 0.04, 0], 0.012).box('finish', [w - 0.2, 0.06, d - 0.2], [0, h - 0.1, 0]).legs('finish', w, d, h - 0.04, 0.065, 0.075)
      kit.rod('ceramic', 0.09, 0.07, [0, h, 0], 0.15, 28)
      break
    case 'roundTable':
      kit.rod('finish', w / 2, 0.035, [0, h - 0.035, 0], w / 2, 48).rod('iron', 0.045, h - 0.035, [0, 0, 0]).rod('iron', w * 0.28, 0.02, [0, 0, 0], w * 0.28, 40)
      break
    case 'diningChair':
      for (const sx of [-1, 1]) {
        kit.rod('leg', 0.013, 0.44, [sx * (w / 2 - 0.05), 0, d / 2 - 0.05], 0.018, 10)
        kit.rod('leg', 0.013, 0.8, [sx * (w / 2 - 0.05), 0, -d / 2 + 0.05], 0.016, 10)
      }
      kit.box('finish', [w - 0.03, 0.045, d - 0.06], [0, 0.43, 0.01], 0.02).box('finish', [w - 0.03, 0.24, 0.03], [0, h - 0.24, -d / 2 + 0.05], 0.014)
      break
    case 'barStool':
      kit.rod('finish', w * 0.44, 0.05, [0, h - 0.05, 0], w * 0.44, 32)
      for (const angle of [0.25, 0.75, 1.25, 1.75]) {
        const [x, z] = [Math.cos(angle * Math.PI) * w * 0.34, Math.sin(angle * Math.PI) * w * 0.34]
        kit.rod('iron', 0.012, h - 0.05, [x, 0, z], 0.012, 10)
      }
      kit.add('iron', new TorusGeometry(w * 0.34, 0.009, 8, 32).rotateX(Math.PI / 2).translate(0, 0.24, 0))
      break
    case 'pendant':
      kit.rod('iron', 0.004, h - 0.22, [0, 0.22, 0], 0.004, 6).rod('finish', w / 2, 0.22, [0, 0, 0], w * 0.12, 36).add('shade', new SphereGeometry(0.055, 16, 12).translate(0, 0.045, 0))
      break
    case 'doubleBed':
      bed(kit, w, d, 2)
      break
    case 'singleBed':
      bed(kit, w, d, 1)
      break
    case 'nightstand':
      kit.legs('leg', w, d, 0.14, 0.03, 0.04)
      kit.box('finish', [w, h - 0.14, d], [0, 0.14, 0], 0.01).box('iron', [0.1, 0.012, 0.02], [0, h - 0.13, d / 2 + 0.006])
      kit.rod('ceramic', 0.05, 0.16, [0, h, -0.04], 0.035, 20).rod('shade', 0.11, 0.15, [0, h + 0.17, -0.04], 0.075, 24)
      break
    case 'wardrobe':
      kit.box('iron', [w - 0.04, 0.08, d - 0.06], [0, 0, -0.02])
      cabinet(kit, w, d, 0.08, h, 0.55, 'side')
      break
    case 'dresser': {
      kit.legs('leg', w, d, 0.12, 0.035, 0.05)
      const drawer = (h - 0.12) / 3
      for (let i = 0; i < 3; i++) cabinet(kit, w, d, 0.12 + i * drawer, 0.12 + (i + 1) * drawer, 0.6, 'top')
      kit.rod('ceramic', 0.05, 0.2, [-w * 0.32, h, 0], 0.07, 20)
      break
    }
    case 'baseUnit':
      worktopUnit(kit, w, d)
      break
    case 'sinkUnit': {
      worktopUnit(kit, w, d)
      kit.box('steel', [w * 0.6, 0.006, d * 0.6], [0, 0.899, 0.03], 0.002).box('iron', [w * 0.54, 0.004, d * 0.5], [0, 0.903, 0.03])
      kit.rod('steel', 0.016, 0.28, [0, 0.9, -d / 2 + 0.07]).box('steel', [0.022, 0.022, 0.2], [0, 1.17, -d / 2 + 0.16], 0.008)
      break
    }
    case 'hobUnit':
      kit.box('iron', [w, 0.1, d - 0.08], [0, 0, -0.03]).box('finish', [w, 0.76, d - 0.03], [0, 0.1, -0.015])
      kit.box('screen', [w - 0.03, 0.58, 0.02], [0, 0.17, d / 2 - 0.02], 0.004).box('steel', [w - 0.12, 0.02, 0.025], [0, 0.68, d / 2 + 0.005], 0.008)
      kit.box('steel', [w - 0.03, 0.08, 0.02], [0, 0.77, d / 2 - 0.02]).box('stone', [w, 0.04, d], [0, 0.86, 0]).box('screen', [w - 0.04, 0.008, d - 0.1], [0, 0.9, 0], 0.003)
      break
    case 'wallUnit':
      cabinet(kit, w, d, 0, h, 0.6, 'bottom')
      break
    case 'fridge':
      kit.box('finish', [w, h, d - 0.03], [0, 0, -0.015], 0.012)
      kit.box('finish', [w - 0.006, h * 0.36, 0.03], [0, 0.03, d / 2 - 0.015], 0.008).box('finish', [w - 0.006, h * 0.6, 0.03], [0, h * 0.385, d / 2 - 0.015], 0.008)
      kit.box('steel', [0.018, 0.34, 0.03], [-w / 2 + 0.06, h * 0.42, d / 2 + 0.012], 0.007).box('steel', [0.018, 0.22, 0.03], [-w / 2 + 0.06, h * 0.24, d / 2 + 0.012], 0.007)
      break
    case 'island':
      kit.box('iron', [w - 0.1, 0.1, d - 0.4], [0, 0, -0.1])
      kit.box('finish', [w - 0.04, 0.77, d - 0.3], [0, 0.1, -0.13])
      modules(w - 0.04, 0.6, (x, m) => kit.box('finish', [m - 0.008, 0.755, 0.018], [x, 0.107, -d / 2 + 0.012], 0.003))
      kit.box('stone', [w, 0.05, d], [0, h - 0.05, 0], 0.006)
      kit.rod('ceramic', 0.1, 0.08, [w * 0.28, h, 0], 0.16, 28)
      break
    case 'toilet':
      kit.box('ceramic', [w, 0.4, 0.17], [0, 0.4, -d / 2 + 0.085], 0.03).box('ceramic', [w * 0.62, 0.38, d * 0.62], [0, 0, 0], 0.08)
      kit.add('ceramic', new CylinderGeometry(0.5, 0.4, 0.09, 36).scale(w, 1, d * 0.72).translate(0, 0.385, 0.08))
      kit.add('linen', new CylinderGeometry(0.5, 0.5, 0.025, 36).scale(w * 0.98, 1, d * 0.71).translate(0, 0.44, 0.08))
      break
    case 'basin':
      cabinet(kit, w, d, 0.28, 0.78, 0.5, 'top')
      kit.box('ceramic', [w + 0.01, 0.06, d + 0.01], [0, 0.78, 0], 0.012)
      kit.add('stone', new CylinderGeometry(0.5, 0.5, 0.006, 36).scale(Math.min(0.5, w * 0.64), 1, d * 0.64).translate(0, 0.841, 0.02))
      kit.rod('steel', 0.014, 0.14, [0, 0.84, -d / 2 + 0.06]).box('steel', [0.02, 0.018, 0.12], [0, 0.97, -d / 2 + 0.11], 0.006)
      kit.box('steel', [w * 0.8, 0.75, 0.015], [0, 1.1, -d / 2 + 0.01], 0.006)
      break
    case 'bath': {
      const rim = 0.07
      kit.box('ceramic', [w, 0.18, d], [0, 0, 0], 0.03)
      for (const side of [-1, 1]) {
        kit.box('ceramic', [w, h, rim], [0, 0, side * (d / 2 - rim / 2)], 0.03).box('ceramic', [rim, h, d], [side * (w / 2 - rim / 2), 0, 0], 0.03)
      }
      kit.rod('steel', 0.015, 0.16, [-w / 2 + 0.035, h, 0]).box('steel', [0.15, 0.02, 0.025], [-w / 2 + 0.1, h + 0.14, 0], 0.008)
      break
    }
    case 'shower':
      kit.box('ceramic', [w, 0.05, d], [0, 0, 0], 0.012).rod('steel', 0.035, 0.006, [0, 0.05, 0])
      kit.box('glass', [0.01, 1.95, d - 0.03], [w / 2 - 0.02, 0.05, 0]).box('steel', [0.022, 1.95, 0.022], [w / 2 - 0.02, 0.05, d / 2 - 0.02])
      kit.rod('steel', 0.012, 1.1, [0, 1, -d / 2 + 0.03]).box('steel', [0.02, 0.02, 0.24], [0, 2.08, -d / 2 + 0.14]).rod('steel', 0.11, 0.014, [0, 2.05, -d / 2 + 0.26], 0.11, 28)
      break
    case 'washer':
      kit.box('finish', [w, h, d - 0.02], [0, 0, -0.01], 0.015)
      kit.add('steel', new CylinderGeometry(w * 0.33, w * 0.33, 0.03, 40).rotateX(Math.PI / 2).translate(0, h * 0.46, d / 2 - 0.01))
      kit.add('screen', new CylinderGeometry(w * 0.26, w * 0.26, 0.034, 40).rotateX(Math.PI / 2).translate(0, h * 0.46, d / 2 - 0.005))
      kit.box('iron', [w * 0.4, 0.05, 0.01], [w * 0.2, h - 0.1, d / 2 - 0.012])
      break
    case 'desk':
      kit.box('finish', [w, 0.03, d], [0, h - 0.03, 0], 0.01).legs('iron', w, d, h - 0.03, 0.035, 0.05)
      kit.box('iron', [0.52, 0.32, 0.02], [0, h + 0.12, -d / 2 + 0.16], 0.008).box('iron', [0.05, 0.13, 0.03], [0, h, -d / 2 + 0.17]).box('iron', [0.2, 0.01, 0.15], [0, h, -d / 2 + 0.17])
      kit.box('joinery', [0.38, 0.015, 0.13], [0, h, 0.08], 0.005)
      break
    case 'officeChair':
      for (let i = 0; i < 5; i++) {
        const angle = (i * 2 * Math.PI) / 5
        kit.add('iron', new BoxGeometry(0.27, 0.03, 0.04).translate(0.135, 0.06, 0).rotateY(angle))
        kit.add('iron', new SphereGeometry(0.03, 10, 8).translate(0.27, 0.03, 0).rotateY(angle))
      }
      kit.rod('iron', 0.025, 0.36, [0, 0.07, 0]).box('finish', [0.48, 0.08, 0.46], [0, 0.43, 0.02], 0.035).box('finish', [0.44, 0.44, 0.06], [0, h - 0.44, -0.2], 0.028).box('iron', [0.05, 0.2, 0.03], [0, 0.44, -0.22])
      break
  }
  return kit.build()
}

const cache = new Map<string, FurniturePart[]>()

/** The meshes for a piece. Pieces of the same type and size share one set of geometry. */
export function furnitureParts(type: ItemType, widthMm: number, depthMm: number): FurniturePart[] {
  const key = `${type} ${widthMm} ${depthMm}`
  const known = cache.get(key)
  if (known) return known
  const parts = build(type, widthMm / 1000, entryOf(type).height / 1000, depthMm / 1000)
  cache.set(key, parts)
  return parts
}
