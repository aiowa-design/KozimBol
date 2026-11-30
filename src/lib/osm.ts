// Реальные объекты из OpenStreetMap через публичный Overpass API (только для прототипа).
import type { Category } from './commands.ts'
import type { Point } from './geo.ts'
import type { Feature, Place } from '../data/places.ts'

type Tags = Record<string, string>

export function categoryOf(t: Tags): Category | null {
  if (t.amenity === 'pharmacy') return 'pharmacy'
  if (t.amenity === 'hospital' || t.amenity === 'clinic') return 'hospital'
  if (t.highway === 'bus_stop') return 'stop'
  if (t.shop) return 'shop'
  if (t.amenity === 'cafe' || t.amenity === 'restaurant' || t.amenity === 'fast_food') return 'cafe'
  if (t.amenity === 'university') return 'university'
  if (['townhall', 'library', 'post_office', 'community_centre'].includes(t.amenity)) return 'public'
  return null
}

export function featuresOf(t: Tags): Feature[] {
  const f: Feature[] = []
  if (t.ramp === 'yes' || t['ramp:wheelchair'] === 'yes') f.push('ramp')
  if (t.elevator === 'yes') f.push('lift')
  if (t['toilets:wheelchair'] === 'yes') f.push('toilet')
  if (t.wheelchair === 'yes') f.push('entrance')
  if (t.tactile_paving === 'yes') f.push('tactile')
  return f
}

export async function loadPlaces(center: Point, radius = 1200): Promise<Place[]> {
  const around = `(around:${radius},${center.lat},${center.lon})`
  // Отдельные лимиты, чтобы многочисленные магазины не вытеснили аптеки и остановки.
  const query = `[out:json][timeout:20];
nwr["amenity"~"^(pharmacy|hospital|clinic|university|townhall|library|post_office|community_centre)$"]${around};out center 250;
node["highway"="bus_stop"]${around};out center 120;
nwr["amenity"~"^(cafe|restaurant|fast_food)$"]${around};out center 150;
nwr["shop"]${around};out center 150;`
  const res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    body: new URLSearchParams({ data: query }),
    signal: AbortSignal.timeout(25000),
  })
  if (!res.ok) throw new Error(`Overpass ${res.status}`)
  const json = (await res.json()) as {
    elements: { type: string; id: number; lat?: number; lon?: number; center?: Point; tags?: Tags }[]
  }
  return json.elements.flatMap((el) => {
    const tags = el.tags ?? {}
    const category = categoryOf(tags)
    const lat = el.lat ?? el.center?.lat
    const lon = el.lon ?? el.center?.lon
    if (!category || lat === undefined || lon === undefined) return []
    const ru = tags['name:ru'] ?? tags.name ?? 'Без названия'
    const kk = tags['name:kk'] ?? tags.name ?? 'Атауы жоқ'
    const address = [tags['addr:street'], tags['addr:housenumber']].filter(Boolean).join(', ') || undefined
    return [{
      id: `${el.type}-${el.id}`, category, lat, lon, name: { kk, ru }, features: featuresOf(tags), source: 'osm' as const,
      address, hours: tags.opening_hours, phone: tags.phone ?? tags['contact:phone'],
    }]
  })
}
