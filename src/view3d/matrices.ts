import { Matrix4, Quaternion, Vector3 } from 'three'
import { entryOf } from '../catalogue/catalogue.ts'
import type { Item } from '../plan/schema.ts'
import type { Bar } from './openingParts.ts'

/** Plan placement to scene transform: mm to m, and clockwise from above to three's turn about y. */
const UP = new Vector3(0, 1, 0)

export function barMatrix(bar: Bar): Matrix4 {
  return new Matrix4().compose(
    new Vector3(bar.centre.x / 1000, (bar.low + bar.high) / 2000, bar.centre.y / 1000),
    new Quaternion().setFromAxisAngle(UP, -bar.angle),
    new Vector3(bar.length / 1000, (bar.high - bar.low) / 1000, bar.thickness / 1000),
  )
}

export function itemMatrix(item: Pick<Item, 'x' | 'y' | 'rotation' | 'type'>): Matrix4 {
  return new Matrix4().compose(
    new Vector3(item.x / 1000, entryOf(item.type).elevation / 1000, item.y / 1000),
    new Quaternion().setFromAxisAngle(UP, (-item.rotation * Math.PI) / 180),
    new Vector3(1, 1, 1),
  )
}
