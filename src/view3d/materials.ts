import { MeshStandardMaterial, type Material } from 'three'

/**
 * Materials shared by every object in the scene. `finish` is white because each instance
 * multiplies it by its own colour.
 */
export const MATERIALS = {
  finish: new MeshStandardMaterial({ color: '#ffffff', roughness: 0.72 }),
  linen: new MeshStandardMaterial({ color: '#f3f0e9', roughness: 0.95 }),
  timber: new MeshStandardMaterial({ color: '#a87f55', roughness: 0.6 }),
  joinery: new MeshStandardMaterial({ color: '#f2f0ea', roughness: 0.55 }),
  leg: new MeshStandardMaterial({ color: '#4a3527', roughness: 0.6 }),
  iron: new MeshStandardMaterial({ color: '#24272b', roughness: 0.45, metalness: 0.5 }),
  steel: new MeshStandardMaterial({ color: '#c4c8ca', roughness: 0.28, metalness: 0.85 }),
  ceramic: new MeshStandardMaterial({ color: '#fbfbf9', roughness: 0.18 }),
  stone: new MeshStandardMaterial({ color: '#d9d6cf', roughness: 0.35 }),
  screen: new MeshStandardMaterial({ color: '#0e1114', roughness: 0.15 }),
  leaf: new MeshStandardMaterial({ color: '#4d7446', roughness: 0.75 }),
  soil: new MeshStandardMaterial({ color: '#3f3026', roughness: 1 }),
  shade: new MeshStandardMaterial({ color: '#fff3dc', roughness: 0.8, emissive: '#ffd9a0', emissiveIntensity: 0.55 }),
  bookRed: new MeshStandardMaterial({ color: '#a5473a', roughness: 0.8 }),
  bookBlue: new MeshStandardMaterial({ color: '#365a78', roughness: 0.8 }),
  bookCream: new MeshStandardMaterial({ color: '#e3d8bf', roughness: 0.8 }),
  glass: new MeshStandardMaterial({ color: '#cfe4e6', roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.2, depthWrite: false }),
} as const satisfies Record<string, Material>

export type MaterialId = keyof typeof MATERIALS
