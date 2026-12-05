import type { Category } from '../lib/commands.ts'
import { DEMO_CENTER, type Point } from '../lib/geo.ts'

export const FEATURES = ['ramp', 'lift', 'toilet', 'entrance', 'tactile'] as const
export type Feature = (typeof FEATURES)[number]
export const CATEGORY_LIST: Category[] = ['pharmacy', 'hospital', 'stop', 'shop', 'cafe', 'university', 'public']

export type Place = Point & {
  id: string
  category: Category
  name: { kk: string; ru: string }
  /** Только положительные сведения; отсутствие = «неизвестно». */
  features: Feature[]
  source: 'demo' | 'osm' | 'mine'
  address?: string
  hours?: string
  phone?: string
}

export type ObstacleKind = 'repair' | 'closed' | 'construction' | 'pothole' | 'temporary'
export type Obstacle = Point & { id: string; kind: ObstacleKind; source: 'demo' | 'user'; date?: string }

const at = (north: number, east: number): Point => ({
  lat: DEMO_CENTER.lat + north / 110540,
  lon: DEMO_CENTER.lon + east / (111320 * Math.cos((DEMO_CENTER.lat * Math.PI) / 180)),
})

const demo = (id: string, category: Category, kk: string, ru: string, n: number, e: number, features: Feature[]): Place => ({
  id: `demo-${id}`, category, name: { kk, ru }, features, source: 'demo', ...at(n, e),
})

export const DEMO_PLACES: Place[] = [
  demo('1', 'pharmacy', 'Демо дәріхана', 'Демо-аптека', 120, 60, ['ramp', 'entrance']),
  demo('2', 'hospital', 'Демо емхана', 'Демо-поликлиника', -260, 180, ['ramp', 'lift', 'toilet', 'tactile']),
  demo('3', 'stop', 'Демо аялдама', 'Демо-остановка', 40, -150, ['tactile']),
  demo('4', 'shop', 'Демо дүкен', 'Демо-магазин', -90, -70, []),
  demo('5', 'cafe', 'Демо кафе', 'Демо-кафе', 190, -220, ['entrance', 'toilet']),
  demo('6', 'university', 'Демо университет', 'Демо-университет', 330, 240, ['ramp', 'lift', 'entrance']),
  demo('7', 'public', 'Демо кітапхана', 'Демо-библиотека', -210, -260, ['ramp', 'lift']),
]

export const DEMO_OBSTACLES: Obstacle[] = [
  { id: 'o1', kind: 'repair', source: 'demo', ...at(70, 30) },
  { id: 'o2', kind: 'closed', source: 'demo', ...at(-150, 90) },
  { id: 'o3', kind: 'construction', source: 'demo', ...at(250, 100) },
  { id: 'o4', kind: 'pothole', source: 'demo', ...at(10, -100) },
  { id: 'o5', kind: 'temporary', source: 'demo', ...at(-60, -190) },
]
