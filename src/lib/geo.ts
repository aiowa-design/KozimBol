export type Point = { lat: number; lon: number }

export const DEMO_CENTER: Point = { lat: 43.2389, lon: 76.8897 } // Алматы

export function distance(a: Point, b: Point): number {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLon = (b.lon - a.lon) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2
  return 12742000 * Math.asin(Math.sqrt(h))
}

/** Расстояние в метрах от точки до ломаной маршрута. */
export function distanceToPath(p: Point, path: Point[]): number {
  if (path.length === 1) return distance(p, path[0])
  const kx = 111320 * Math.cos((p.lat * Math.PI) / 180)
  const xy = (q: Point) => [(q.lon - p.lon) * kx, (q.lat - p.lat) * 110540]
  let best = Infinity
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = xy(path[i - 1])
    const [bx, by] = xy(path[i])
    const dx = bx - ax
    const dy = by - ay
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)))
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy))
  }
  return best
}

/** Сторона света от a к b: 0 — север, далее по часовой стрелке через 45°. */
export function direction(a: Point, b: Point): number {
  const dx = (b.lon - a.lon) * Math.cos((a.lat * Math.PI) / 180)
  const angle = (Math.atan2(dx, b.lat - a.lat) * 180) / Math.PI
  return Math.round(((angle + 360) % 360) / 45) % 8
}

export function currentPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('no geolocation'))
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 })
  })
}
