import { useEffect, useMemo, useRef } from 'react'
import { boundsOf } from '../geometry/polygon.ts'
import { polygonPath } from '../plan/openingSymbol.ts'
import type { Plan } from '../plan/schema.ts'
import { openingOutline } from '../plan/solids.ts'
import { roomRegions, structureOf } from '../plan/structure.ts'
import type { Walker } from './walkState.ts'

/** A small plan that shows where the walker is. Tapping a spot goes there. */
export function MiniMap({ plan, walker }: { plan: Plan; walker: Walker }) {
  const svg = useRef<SVGSVGElement>(null)
  const marker = useRef<SVGGElement>(null)
  const { walls, gaps, rooms, bounds } = useMemo(() => {
    const { footprints } = structureOf(plan)
    const outlines = [...footprints.values()].map((footprint) => footprint.polygon)
    return {
      bounds: boundsOf(outlines.flat()) ?? { minX: 0, minY: 0, maxX: 1000, maxY: 1000 },
      walls: outlines.map(polygonPath).join(''),
      rooms: roomRegions(plan).map(({ region }) => polygonPath(region.outline)).join(''),
      gaps: Object.values(plan.openings)
        .flatMap((opening) => {
          const wall = footprints.get(opening.wallId)
          return wall && opening.kind === 'door' ? [polygonPath(openingOutline(wall, opening))] : []
        })
        .join(''),
    }
  }, [plan])
  const [width, height] = [bounds.maxX - bounds.minX, bounds.maxY - bounds.minY]
  const pad = Math.max(width, height) * 0.05

  // The position changes every frame, so the marker is moved directly instead of re-rendering.
  useEffect(() => {
    let frame = 0
    const follow = () => {
      const degrees = (walker.heading * 180) / Math.PI
      marker.current?.setAttribute('transform', `translate(${walker.position.x} ${walker.position.y}) rotate(${degrees})`)
      frame = requestAnimationFrame(follow)
    }
    frame = requestAnimationFrame(follow)
    return () => cancelAnimationFrame(frame)
  }, [walker])

  const goTo = (event: React.MouseEvent) => {
    const matrix = svg.current?.getScreenCTM()
    if (!matrix) return
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
    walker.jumpTo({ x: point.x, y: point.y })
  }

  return (
    <svg
      ref={svg}
      data-testid="mini-map"
      role="img"
      aria-label="Map of the home with your position. Tap to jump to a spot."
      viewBox={`${bounds.minX - pad} ${bounds.minY - pad} ${width + 2 * pad} ${height + 2 * pad}`}
      className="h-32 max-w-48 cursor-pointer rounded-lg border border-line bg-surface p-1 md:h-44 md:max-w-64"
      onClick={goTo}
    >
      <path d={rooms} fill="var(--surface-sunken)" />
      <path d={walls} fill="var(--poche)" />
      <path d={gaps} fill="var(--surface-sunken)" />
      <g ref={marker}>
        <path d="M0 0L-900 -1700A1900 1900 0 0 1 900 -1700Z" fill="var(--accent)" opacity={0.25} />
        <circle r={260} fill="var(--accent)" />
      </g>
    </svg>
  )
}

/** A thumb stick for touch screens. */
export function ThumbStick({ walker }: { walker: Walker }) {
  const knob = useRef<HTMLSpanElement>(null)
  const move = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const box = event.currentTarget.getBoundingClientRect()
    const radius = box.width / 2
    const x = (event.clientX - box.left - radius) / radius
    const y = (event.clientY - box.top - radius) / radius
    const size = Math.max(1, Math.hypot(x, y))
    walker.setStick(-y / size, x / size)
    if (knob.current) knob.current.style.transform = `translate(${(x / size) * 34}px, ${(y / size) * 34}px)`
  }
  const release = () => {
    walker.setStick(0, 0)
    if (knob.current) knob.current.style.transform = ''
  }
  return (
    <div
      role="application"
      aria-label="Walking stick. Drag to walk."
      className="grid size-28 touch-none place-items-center rounded-full border border-line bg-surface/85"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        move(event)
      }}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <span ref={knob} className="size-12 rounded-full bg-accent" />
    </div>
  )
}
