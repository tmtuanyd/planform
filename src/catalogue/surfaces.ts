export const FLOORS = {
  oak: { label: 'Oak boards', hex: '#cda878' },
  walnut: { label: 'Walnut boards', hex: '#8d6547' },
  herringbone: { label: 'Oak herringbone', hex: '#c79f6d' },
  tile: { label: 'White tile', hex: '#e6e7e4' },
  slate: { label: 'Slate tile', hex: '#6f787b' },
  terrazzo: { label: 'Terrazzo', hex: '#ddd8cf' },
  concrete: { label: 'Concrete', hex: '#b5b6b2' },
  carpet: { label: 'Wool carpet', hex: '#c3bbad' },
  deck: { label: 'Timber deck (outdoor)', hex: '#a98a68' },
  grass: { label: 'Grass (outdoor)', hex: '#8fa766' },
} as const
export type FloorId = keyof typeof FLOORS
export const FLOOR_IDS = Object.keys(FLOORS) as [FloorId, ...FloorId[]]

/** Outdoor floors have no ceiling and do not count towards the internal area. */
export const isOutdoor = (floor: FloorId): boolean => floor === 'deck' || floor === 'grass'

export const PAINTS = {
  white: { label: 'White', hex: '#f4f2ed' },
  linen: { label: 'Linen', hex: '#e6dccb' },
  blush: { label: 'Blush', hex: '#e2c4b5' },
  ochre: { label: 'Ochre', hex: '#d2a963' },
  sage: { label: 'Sage', hex: '#aebba0' },
  sky: { label: 'Sky', hex: '#b4c8d2' },
  forest: { label: 'Forest', hex: '#48604f' },
  night: { label: 'Night', hex: '#3b4656' },
} as const
export type PaintId = keyof typeof PAINTS
export const PAINT_IDS = Object.keys(PAINTS) as [PaintId, ...PaintId[]]
