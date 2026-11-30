// Минимальная «скользящая» карта на тайлах OpenStreetMap без внешних зависимостей.
// Вся информация карты дублируется списком, поэтому для диктора она не обязательна.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Point } from '../lib/geo.ts'

const TILE = 256

function project(p: Point, z: number) {
  const n = TILE * 2 ** z
  const s = Math.sin((p.lat * Math.PI) / 180)
  return { x: ((p.lon + 180) / 360) * n, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n }
}
function unproject(x: number, y: number, z: number): Point {
  const n = TILE * 2 ** z
  return { lon: (x / n) * 360 - 180, lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI }
}

export type Marker = Point & { id: string; label: string; kind: 'place' | 'obstacle' | 'me' | 'target'; color?: string; symbol?: string }

type Props = {
  center: Point
  markers: Marker[]
  path?: Point[]
  onSelect?: (id: string) => void
  labels: { map: string; zoomIn: string; zoomOut: string }
  tall?: boolean
}

export function TileMap({ center, markers, path, onSelect, labels, tall }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 360, h: 260 })
  const [zoom, setZoom] = useState(16)
  const [view, setView] = useState(center)
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef(0)
  const clamp = (z: number) => Math.max(11, Math.min(19, z))
  const release = (id: number) => { fingers.current.delete(id); pinch.current = 0 }

  useEffect(() => setView(center), [center.lat, center.lon])
  useEffect(() => {
    const el = box.current!
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const c = project(view, zoom)
  const left = c.x - size.w / 2
  const top = c.y - size.h / 2
  const screen = (p: Point) => {
    const q = project(p, zoom)
    return { x: q.x - left, y: q.y - top }
  }

  const tiles: ReactNode[] = []
  for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + size.w) / TILE); tx++) {
    for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + size.h) / TILE); ty++) {
      tiles.push(
        <img key={`${zoom}/${tx}/${ty}`} alt="" draggable={false} referrerPolicy="strict-origin-when-cross-origin"
          src={`https://tile.openstreetmap.org/${zoom}/${tx}/${ty}.png`}
          style={{ position: 'absolute', left: tx * TILE - left, top: ty * TILE - top, width: TILE, height: TILE, maxWidth: 'none' }} />,
      )
    }
  }

  const color = { place: '#0b1e3f', obstacle: '#ffc53d', me: '#d6006e', target: '#6b3fa0' }

  return (
    <div role="region" aria-label={labels.map} className="relative overflow-hidden rounded-2xl border-2 border-teal bg-slate-300">
      <div ref={box} className={`relative touch-none cursor-grab select-none ${tall ? 'h-[70vh]' : 'h-96'}`}
        onWheel={(e) => setZoom((z) => clamp(z + (e.deltaY < 0 ? 1 : -1)))}
        onDoubleClick={() => setZoom((z) => clamp(z + 1))}
        onPointerDown={(e) => {
          if ((e.target as Element).closest('button')) return
          fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          const last = fingers.current.get(e.pointerId)
          if (!last) return
          fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          if (fingers.current.size === 2) {
            // Щипок двумя пальцами меняет масштаб.
            const [p, q] = [...fingers.current.values()]
            const gap = Math.hypot(p.x - q.x, p.y - q.y)
            if (!pinch.current) pinch.current = gap
            else if (gap > pinch.current * 1.35 || gap < pinch.current / 1.35) {
              const step = gap > pinch.current ? 1 : -1
              pinch.current = gap
              setZoom((z) => clamp(z + step))
            }
            return
          }
          const dx = e.clientX - last.x
          const dy = e.clientY - last.y
          setView((v) => {
            const q = project(v, zoom)
            return unproject(q.x - dx, q.y - dy, zoom)
          })
        }}
        onPointerUp={(e) => release(e.pointerId)}
        onPointerCancel={(e) => release(e.pointerId)}>
        {tiles}
        {path && (
          <svg aria-hidden="true" className="pointer-events-none absolute inset-0" width={size.w} height={size.h}>
            <polyline fill="none" stroke="#6d28d9" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"
              points={path.map((p) => { const s = screen(p); return `${s.x},${s.y}` }).join(' ')} />
          </svg>
        )}
        {markers.map((m) => {
          const s = screen(m)
          if (s.x < -20 || s.y < -20 || s.x > size.w + 20 || s.y > size.h + 20) return null
          return (
            <button key={m.id} type="button" tabIndex={-1} aria-hidden="true" title={m.label} onClick={() => onSelect?.(m.id)}
              className="absolute grid h-9 w-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-3 border-white text-base font-black"
              style={{ left: s.x, top: s.y, background: m.kind === 'place' && m.color ? m.color : color[m.kind], color: m.kind === 'obstacle' ? '#000' : '#fff' }}>
              {m.kind === 'obstacle' ? '!' : m.kind === 'me' ? '●' : (m.symbol ?? m.label.charAt(0))}
            </button>
          )
        })}
      </div>
      <div className="absolute right-2 top-2 flex flex-col gap-2">
        <button type="button" aria-label={labels.zoomIn} className="h-12 w-12 rounded-xl border-2 border-teal bg-bg text-2xl text-ink font-bold" onClick={() => setZoom((z) => clamp(z + 1))}>+</button>
        <button type="button" aria-label={labels.zoomOut} className="h-12 w-12 rounded-xl border-2 border-teal bg-bg text-2xl text-ink font-bold" onClick={() => setZoom((z) => clamp(z - 1))}>−</button>
      </div>
      <a className="absolute bottom-0 right-0 bg-white px-2 text-xs text-navy underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
    </div>
  )
}
