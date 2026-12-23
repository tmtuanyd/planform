import { entryOf } from '../catalogue/catalogue.ts'
import { symbolFor, type SymbolShape } from '../catalogue/symbols.ts'
import { boundsOf, containsPoint, edgesOf, type Bounds } from '../geometry/polygon.ts'
import { formatArea, formatLength, type UnitSystem } from '../geometry/units.ts'
import { openingSymbol, polygonPath } from '../plan/openingSymbol.ts'
import { labelObstacles, layoutRoomLabel } from '../plan/roomLabels.ts'
import type { Item, Plan } from '../plan/schema.ts'
import { wallPoint } from '../plan/solids.ts'
import { roomRegions, structureOf } from '../plan/structure.ts'

/** A3 landscape in millimetres of paper. */
const SHEET = { width: 420, height: 297 }
const MARGIN = 10
const TITLE_HEIGHT = 20
/** Paper kept on every side of the plan for dimension lines. */
const DIMENSION_SPACE = 26
const SCALES = [20, 25, 50, 75, 100, 125, 150, 200, 250, 500, 1000, 2000]

/** Room names and sizes, in millimetres of paper. */
const LETTERING = 2.8

const INK = '#17211e'
const SOFT = '#7a8783'

type Side = 'top' | 'bottom' | 'left' | 'right'

export interface DimensionChain {
  side: Side
  /** Positions along the side, ascending, in plan mm. */
  stops: number[]
}

/**
 * The measurements along each side of the building: its outer corners and the edges of the
 * openings between them. The first and last stop give the overall size.
 */
export function dimensionChains(plan: Plan): DimensionChain[] {
  const { shells, footprints, rooms } = structureOf(plan)
  const stops: Record<Side, number[]> = { top: [], bottom: [], left: [], right: [] }
  const add = (nx: number, ny: number, points: readonly { x: number; y: number }[]) => {
    if (Math.abs(ny) > 0.999) stops[ny < 0 ? 'top' : 'bottom'].push(...points.map((p) => p.x))
    else if (Math.abs(nx) > 0.999) stops[nx < 0 ? 'left' : 'right'].push(...points.map((p) => p.y))
  }
  for (const shell of shells) {
    // Shells run anticlockwise on screen, so the outside is on the right hand of each edge.
    for (const [a, b] of edgesOf(shell)) {
      const size = Math.hypot(b.x - a.x, b.y - a.y)
      if (size > 20) add(-(b.y - a.y) / size, (b.x - a.x) / size, [a, b])
    }
  }
  for (const opening of Object.values(plan.openings)) {
    const wall = footprints.get(opening.wallId)
    if (!wall) continue
    for (const side of [-1, 1]) {
      const outside = wallPoint(wall, opening.offset, side * (wall.thickness / 2 + 20))
      if (rooms.some((room) => containsPoint(room.outline, outside))) continue
      const ends = [wallPoint(wall, opening.offset - opening.width / 2, 0), wallPoint(wall, opening.offset + opening.width / 2, 0)]
      add(-wall.dir.y * side, wall.dir.x * side, ends)
    }
  }
  return (Object.keys(stops) as Side[]).flatMap((side) => {
    const sorted = stops[side].sort((p, q) => p - q).filter((stop, i, all) => i === 0 || stop - (all[i - 1] ?? 0) > 5)
    return sorted.length > 1 ? [{ side, stops: sorted }] : []
  })
}

/** The largest usual scale at which the plan and its dimensions fit on the sheet. */
export function sheetScale(bounds: Bounds): number {
  const width = SHEET.width - 2 * MARGIN - 2 * DIMENSION_SPACE
  const height = SHEET.height - 2 * MARGIN - TITLE_HEIGHT - 2 * DIMENSION_SPACE
  const needed = Math.max((bounds.maxX - bounds.minX) / width, (bounds.maxY - bounds.minY) / height)
  return SCALES.find((scale) => scale >= needed) ?? Math.ceil(needed / 1000) * 1000
}

const n = (value: number): string => String(Math.round(value * 1000) / 1000)
const escape = (text: string): string => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

/** Draws the plan to scale on an A3 sheet, as an SVG that prints at true size. */
export function drawSheet(plan: Plan, units: UnitSystem): string {
  const { footprints, shells } = structureOf(plan)
  const bounds = boundsOf([...shells.flat(), ...Object.values(plan.nodes)]) ?? { minX: 0, minY: 0, maxX: 1, maxY: 1 }
  const scale = sheetScale(bounds)
  const obstacles = labelObstacles(plan)
  const area = { x: SHEET.width / 2, y: (SHEET.height - TITLE_HEIGHT) / 2 }
  const centre = { x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2 }
  const paper = (x: number, y: number) => ({ x: area.x + (x - centre.x) / scale, y: area.y + (y - centre.y) / scale })

  // Inside the plan group a pen of 0.1 mm on paper is 0.1 × scale in plan units.
  const pen = (mm: number) => `stroke-width="${n(mm * scale)}"`
  const furniture = Object.values(plan.items)
    .sort((p, q) => Number(entryOf(q.type).stacking === 'flat') - Number(entryOf(p.type).stacking === 'flat'))
    .map(itemSvg)
    .join('')
  const walls = [...footprints.values()].map((footprint) => polygonPath(footprint.polygon)).join('')
  const openings = Object.values(plan.openings).map((opening) => {
    const wall = footprints.get(opening.wallId)
    if (!wall) return ''
    const { gap, strokes } = openingSymbol(wall, opening)
    const lines = strokes.map(({ d, weight }) => `<path d="${d}" fill="none" ${pen(weight === 'thick' ? 0.3 : 0.13)}${weight === 'dashed' ? ` stroke-dasharray="${n(1.2 * scale)} ${n(0.8 * scale)}"` : ''}/>`)
    return `<path d="${polygonPath(gap)}" fill="#fff" stroke="#fff" ${pen(0.1)}/>${lines.join('')}`
  })

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SHEET.width}mm" height="${SHEET.height}mm" viewBox="0 0 ${SHEET.width} ${SHEET.height}" font-family="'Mona Sans', 'Helvetica Neue', Arial, sans-serif" fill="${INK}">`,
    `<title>${escape(plan.name)}, floor plan at 1:${scale}</title>`,
    `<rect width="${SHEET.width}" height="${SHEET.height}" fill="#fff"/>`,
    `<g transform="translate(${n(area.x)} ${n(area.y)}) scale(${1 / scale}) translate(${n(-centre.x)} ${n(-centre.y)})">`,
    `<g fill="none" stroke="${SOFT}" ${pen(0.11)}>${furniture}</g>`,
    `<path d="${walls}" fill="${INK}" stroke="${INK}" ${pen(0.05)}/>`,
    `<g stroke="${INK}">${openings.join('')}</g>`,
    '</g>',
    ...roomRegions(plan).map(({ room, region }) => {
      const box = boundsOf(region.outline)
      const isRectangle = box && region.holes.length === 0 && Math.abs((box.maxX - box.minX) * (box.maxY - box.minY) - region.area) < region.area * 0.001
      const details = [formatArea(region.area, units), ...(isRectangle ? [`${formatLength(box.maxX - box.minX, units)} × ${formatLength(box.maxY - box.minY, units)}`] : [])]
      const label = layoutRoomLabel(room.name, details, region, LETTERING * scale, obstacles)
      const lines = label?.lines.map(({ text, y, isName }) => {
        const at = paper(label.x, y)
        return `<text x="${n(at.x)}" y="${n(at.y)}"${isName ? ' font-weight="700"' : ''}>${escape(text)}</text>`
      })
      return `<g text-anchor="middle" font-size="${LETTERING}" stroke="#fff" stroke-width="1" paint-order="stroke" stroke-linejoin="round">${lines?.join('') ?? ''}</g>`
    }),
    ...dimensionChains(plan).map((chain) => chainSvg(chain, paper, paperBounds(bounds, paper), units)),
    titleBlock(plan, scale, units),
    '</svg>',
  ].join('\n')
}

type ToPaper = (x: number, y: number) => { x: number; y: number }

function paperBounds(bounds: Bounds, paper: ToPaper): Bounds {
  const [low, high] = [paper(bounds.minX, bounds.minY), paper(bounds.maxX, bounds.maxY)]
  return { minX: low.x, minY: low.y, maxX: high.x, maxY: high.y }
}

function chainSvg({ side, stops }: DimensionChain, paper: ToPaper, edge: Bounds, units: UnitSystem): string {
  const isHorizontal = side === 'top' || side === 'bottom'
  const outwards = side === 'top' || side === 'left' ? -1 : 1
  const base = { top: edge.minY, bottom: edge.maxY, left: edge.minX, right: edge.maxX }[side]
  const place = (stop: number) => (isHorizontal ? paper(stop, 0).x : paper(0, stop).y)

  const row = (points: number[], away: number): string => {
    const level = base + outwards * away
    const xy = (along: number, across: number) => (isHorizontal ? `${n(along)} ${n(across)}` : `${n(across)} ${n(along)}`)
    const [first, last] = [place(points[0] ?? 0), place(points.at(-1) ?? 0)]
    const ticks = points.map(place).map((at) => {
      const slash = isHorizontal ? `M${n(at - 0.9)} ${n(level + 0.9)}l1.8 -1.8` : `M${n(level - 0.9)} ${n(at + 0.9)}l1.8 -1.8`
      return `<path d="M${xy(at, level - outwards * 3)}L${xy(at, level + outwards * 1.2)}" stroke-width="0.09"/><path d="${slash}" stroke-width="0.3"/>`
    })
    const labels = points.slice(1).map((stop, i) => {
      const from = points[i] ?? stop
      const text = formatLength(stop - from, units).replace(' m', '')
      const room = place(stop) - place(from)
      // A label wider than its segment is lifted clear of its neighbours.
      const lift = room < text.length * 1.35 ? 3.4 : 0.9
      const [x, y] = isHorizontal ? [(place(from) + place(stop)) / 2, level - lift] : [level - lift, (place(from) + place(stop)) / 2]
      return `<text x="${n(x)}" y="${n(y)}" text-anchor="middle"${isHorizontal ? '' : ` transform="rotate(-90 ${n(x)} ${n(y)})"`}>${escape(text)}</text>`
    })
    return `<path d="M${xy(first, level)}L${xy(last, level)}" stroke-width="0.13"/>${ticks.join('')}<g stroke="none" font-size="2.4">${labels.join('')}</g>`
  }

  const [first, last] = [stops[0] ?? 0, stops.at(-1) ?? 0]
  const isSimple = stops.length === 2
  return `<g stroke="${INK}">${row(stops, 9)}${isSimple ? '' : row([first, last], 18)}</g>`
}

function titleBlock(plan: Plan, scale: number, units: UnitSystem): string {
  const top = SHEET.height - MARGIN - TITLE_HEIGHT + 4
  const right = SHEET.width - MARGIN
  // A round length that is 40 to 100 mm long on paper.
  const step = units === 'metric' ? 1000 : 304.8
  const parts = [1, 2, 5, 10, 20, 50, 100].find((count) => (count * 4 * step) / scale >= 40) ?? 100
  const block = (parts * step) / scale
  const barLeft = SHEET.width / 2 - 2 * block
  const bar = [0, 1, 2, 3].map((i) => `<rect x="${n(barLeft + i * block)}" y="${top + 5}" width="${n(block)}" height="1.6" fill="${i % 2 === 0 ? INK : '#fff'}" stroke="${INK}" stroke-width="0.15"/>`)
  const ticks = [0, 2, 4].map((i) => `<text x="${n(barLeft + i * block)}" y="${top + 10}" text-anchor="middle" font-size="2.4">${i * parts}${i === 4 ? (units === 'metric' ? ' m' : ' ft') : ''}</text>`)
  return [
    `<path d="M${MARGIN} ${top - 2}H${right}" stroke="${INK}" stroke-width="0.35"/>`,
    `<text x="${MARGIN}" y="${top + 6}" font-size="6" font-weight="700">${escape(plan.name)}</text>`,
    `<text x="${MARGIN}" y="${top + 11}" font-size="2.7">Floor plan. Dimensions in ${units === 'metric' ? 'metres' : 'feet and inches'}, to the outside of the walls.</text>`,
    ...bar,
    ...ticks,
    `<text x="${right - 14}" y="${top + 6}" text-anchor="end" font-size="6" font-weight="700">1:${scale}</text>`,
    `<text x="${right - 14}" y="${top + 11}" text-anchor="end" font-size="2.7">at A3. Drawn with Planform.</text>`,
    `<g transform="translate(${right - 4} ${top + 6})"><circle r="4" fill="none" stroke="${INK}" stroke-width="0.2"/><path d="M0 -4L1.6 2.6L0 1.5L-1.6 2.6Z"/></g>`,
    `<text x="${right - 4}" y="${top + 13.4}" text-anchor="middle" font-size="2.7" font-weight="700">N</text>`,
  ].join('')
}

function itemSvg(item: Item): string {
  const shapes = symbolFor(item.type, item.width, item.depth).map(shapeSvg).join('')
  return `<g transform="translate(${n(item.x)} ${n(item.y)}) rotate(${item.rotation})">${shapes}</g>`
}

function shapeSvg(shape: SymbolShape): string {
  switch (shape.kind) {
    case 'rect':
      return `<rect x="${n(shape.x)}" y="${n(shape.y)}" width="${n(Math.max(0, shape.width))}" height="${n(Math.max(0, shape.height))}" rx="${n(shape.radius)}"/>`
    case 'ellipse':
      return `<ellipse cx="${n(shape.cx)}" cy="${n(shape.cy)}" rx="${n(shape.rx)}" ry="${n(shape.ry)}"/>`
    case 'line':
      return `<path d="M${n(shape.x1)} ${n(shape.y1)}L${n(shape.x2)} ${n(shape.y2)}"/>`
  }
}
