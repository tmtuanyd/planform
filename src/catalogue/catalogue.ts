export const CATEGORIES = ['Living', 'Dining', 'Bedroom', 'Kitchen', 'Bathroom', 'Work'] as const
export type Category = (typeof CATEGORIES)[number]

export interface CatalogueEntry {
  label: string
  category: Category
  /** Default size in mm. Depth runs from the back (against a wall) to the front. */
  width: number
  depth: number
  height: number
  /** Height of the underside above the floor, for things hung on a wall or ceiling. */
  elevation: number
  /** Allowed [min, max] for width and depth. Null for products that come in one size. */
  resize: { width: [number, number]; depth: [number, number] } | null
  /**
   * How the piece shares floor space. `flat` lies under other things, `surface` has free
   * space below it, and `seat` may be pushed under a surface.
   */
  stacking: 'solid' | 'flat' | 'surface' | 'seat'
  /** Default main colour, as a key of FINISHES. */
  finish: FinishId
}

export const FINISHES = {
  chalk: { label: 'Chalk', hex: '#f1efea' },
  sand: { label: 'Sand', hex: '#d3c4ab' },
  clay: { label: 'Clay', hex: '#b5694a' },
  mustard: { label: 'Mustard', hex: '#cf9a3a' },
  moss: { label: 'Moss', hex: '#6b7a4f' },
  petrol: { label: 'Petrol', hex: '#2f5d66' },
  slate: { label: 'Slate', hex: '#68727b' },
  ink: { label: 'Ink', hex: '#2b2f36' },
  oak: { label: 'Oak', hex: '#c69c6d' },
  walnut: { label: 'Walnut', hex: '#7b5236' },
} as const
export type FinishId = keyof typeof FINISHES
export const FINISH_IDS = Object.keys(FINISHES) as [FinishId, ...FinishId[]]

const base = { elevation: 0, resize: null, stacking: 'solid' } as const

export const CATALOGUE = {
  sofa: { ...base, label: 'Sofa', category: 'Living', width: 2200, depth: 920, height: 800, resize: { width: [1400, 3000], depth: [800, 1100] }, finish: 'slate' },
  cornerSofa: { ...base, label: 'Corner sofa', category: 'Living', width: 2700, depth: 1650, height: 800, resize: { width: [2100, 3400], depth: [1400, 2200] }, finish: 'sand' },
  armchair: { ...base, label: 'Armchair', category: 'Living', width: 820, depth: 820, height: 780, finish: 'clay' },
  coffeeTable: { ...base, label: 'Coffee table', category: 'Living', width: 1100, depth: 600, height: 380, resize: { width: [600, 1600], depth: [400, 1000] }, finish: 'oak' },
  sideTable: { ...base, label: 'Side table', category: 'Living', width: 450, depth: 450, height: 520, finish: 'walnut' },
  mediaUnit: { ...base, label: 'TV and media unit', category: 'Living', width: 1800, depth: 420, height: 1250, resize: { width: [1200, 2600], depth: [350, 550] }, finish: 'oak' },
  bookcase: { ...base, label: 'Bookcase', category: 'Living', width: 1000, depth: 320, height: 2000, resize: { width: [500, 2400], depth: [250, 450] }, finish: 'oak' },
  rug: { ...base, label: 'Rug', category: 'Living', width: 2400, depth: 1700, height: 12, resize: { width: [800, 5000], depth: [500, 4000] }, stacking: 'flat', finish: 'sand' },
  floorLamp: { ...base, label: 'Floor lamp', category: 'Living', width: 400, depth: 400, height: 1600, finish: 'ink' },
  plant: { ...base, label: 'Potted plant', category: 'Living', width: 500, depth: 500, height: 1300, finish: 'chalk' },
  diningTable: { ...base, label: 'Dining table', category: 'Dining', width: 1800, depth: 900, height: 740, resize: { width: [800, 3000], depth: [700, 1200] }, stacking: 'surface', finish: 'oak' },
  roundTable: { ...base, label: 'Round table', category: 'Dining', width: 1100, depth: 1100, height: 740, stacking: 'surface', finish: 'walnut' },
  diningChair: { ...base, label: 'Dining chair', category: 'Dining', width: 460, depth: 520, height: 820, stacking: 'seat', finish: 'ink' },
  barStool: { ...base, label: 'Bar stool', category: 'Dining', width: 400, depth: 400, height: 680, stacking: 'seat', finish: 'oak' },
  pendant: { ...base, label: 'Pendant light', category: 'Dining', width: 420, depth: 420, height: 900, elevation: 1700, finish: 'ink' },
  doubleBed: { ...base, label: 'Double bed', category: 'Bedroom', width: 1700, depth: 2120, height: 1000, resize: { width: [1450, 2100], depth: [2000, 2300] }, finish: 'petrol' },
  singleBed: { ...base, label: 'Single bed', category: 'Bedroom', width: 980, depth: 2100, height: 900, finish: 'moss' },
  nightstand: { ...base, label: 'Nightstand', category: 'Bedroom', width: 450, depth: 400, height: 500, finish: 'oak' },
  wardrobe: { ...base, label: 'Wardrobe', category: 'Bedroom', width: 1800, depth: 600, height: 2200, resize: { width: [600, 3600], depth: [450, 700] }, finish: 'chalk' },
  dresser: { ...base, label: 'Chest of drawers', category: 'Bedroom', width: 1200, depth: 480, height: 800, resize: { width: [600, 1800], depth: [400, 550] }, finish: 'oak' },
  baseUnit: { ...base, label: 'Kitchen units', category: 'Kitchen', width: 1200, depth: 620, height: 900, resize: { width: [300, 4800], depth: [500, 900] }, finish: 'moss' },
  sinkUnit: { ...base, label: 'Sink unit', category: 'Kitchen', width: 900, depth: 620, height: 900, resize: { width: [600, 1500], depth: [500, 700] }, finish: 'moss' },
  hobUnit: { ...base, label: 'Oven and hob', category: 'Kitchen', width: 600, depth: 620, height: 900, finish: 'moss' },
  wallUnit: { ...base, label: 'Wall cabinets', category: 'Kitchen', width: 1200, depth: 350, height: 720, elevation: 1450, resize: { width: [300, 4800], depth: [300, 400] }, finish: 'chalk' },
  fridge: { ...base, label: 'Fridge freezer', category: 'Kitchen', width: 600, depth: 660, height: 1950, finish: 'chalk' },
  island: { ...base, label: 'Kitchen island', category: 'Kitchen', width: 1900, depth: 900, height: 920, resize: { width: [1000, 3600], depth: [700, 1300] }, stacking: 'surface', finish: 'petrol' },
  toilet: { ...base, label: 'Toilet', category: 'Bathroom', width: 380, depth: 660, height: 800, finish: 'chalk' },
  basin: { ...base, label: 'Basin and vanity', category: 'Bathroom', width: 800, depth: 480, height: 860, resize: { width: [500, 1600], depth: [400, 600] }, finish: 'oak' },
  bath: { ...base, label: 'Bath', category: 'Bathroom', width: 1700, depth: 750, height: 580, finish: 'chalk' },
  shower: { ...base, label: 'Shower', category: 'Bathroom', width: 900, depth: 900, height: 2050, resize: { width: [700, 1600], depth: [700, 1200] }, finish: 'chalk' },
  washer: { ...base, label: 'Washing machine', category: 'Bathroom', width: 600, depth: 600, height: 850, finish: 'chalk' },
  desk: { ...base, label: 'Desk', category: 'Work', width: 1400, depth: 700, height: 740, resize: { width: [800, 2000], depth: [500, 900] }, stacking: 'surface', finish: 'oak' },
  officeChair: { ...base, label: 'Office chair', category: 'Work', width: 600, depth: 600, height: 950, stacking: 'seat', finish: 'slate' },
} as const satisfies Record<string, CatalogueEntry>

export type ItemType = keyof typeof CATALOGUE
export const ITEM_TYPES = Object.keys(CATALOGUE) as [ItemType, ...ItemType[]]

/** The entry with its fields widened to the shared interface, for code that handles any type. */
export const entryOf = (type: ItemType): CatalogueEntry => CATALOGUE[type]
