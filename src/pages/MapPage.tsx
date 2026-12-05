import { useEffect, useMemo, useRef, useState } from 'react'
import { myPlaceToPlace, useApp } from '../app-context.tsx'
import { Confirm, Title, Toggle } from '../components/ui.tsx'
import { TileMap, type Marker } from '../components/TileMap.tsx'
import { CATEGORY_LIST, DEMO_OBSTACLES, DEMO_PLACES, FEATURES, type Feature, type ObstacleKind, type Place } from '../data/places.ts'
import { parseCommand, type Category } from '../lib/commands.ts'
import { currentPosition, direction, distance, type Point } from '../lib/geo.ts'
import { loadPlaces } from '../lib/osm.ts'
import type { T } from '../i18n.ts'

export const categoryLabel = (t: T, c: Category) => (c === 'stop' ? t.stop_ : t[c])
export const formatDistance = (t: T, m: number) =>
  m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} ${t.meters}` : `${(m / 1000).toFixed(1)} ${t.km}`

const STYLE: Record<Category, { color: string; symbol: string }> = {
  pharmacy: { color: '#047857', symbol: '✚' }, hospital: { color: '#b91c1c', symbol: 'H' }, stop: { color: '#1d4ed8', symbol: 'A' },
  shop: { color: '#7c3aed', symbol: '$' }, cafe: { color: '#9a3412', symbol: '☕' }, university: { color: '#0e7490', symbol: 'U' }, public: { color: '#334155', symbol: '⌂' },
}

const KINDS: ObstacleKind[] = ['repair', 'closed', 'construction', 'pothole', 'temporary']

export function MapPage() {
  const app = useApp()
  const { startListening, handleText, listening, t, lang, say, go, intent, setIntent, places, setPlaces, origin, position, setPosition, destination, setDestination, reports } = app
  const [category, setCategory] = useState<Category | null>(null)
  const [features, setFeatures] = useState<Feature[]>([])
  const [query, setQuery] = useState('')
  const [asking, setAsking] = useState(false)
  const [loading, setLoading] = useState(false)
  const [kind, setKind] = useState<ObstacleKind>('temporary')
  const isDemo = places === DEMO_PLACES
  const [tall, setTall] = useState(false)
  const [recenter, setRecenter] = useState(0)
  const [customName, setCustomName] = useState('')
  const { myPlaces, savePlace, removePlace } = app
  const voiceMode = app.settings.simple
  const save = async (k: 'home' | 'work' | 'clinic' | 'custom') => {
    if (k === 'custom' && !customName.trim()) return say(t.customName)
    try {
      const label = await savePlace(k, customName)
      setCustomName('')
      say(`${label}: ${t.placeSaved}.`)
    } catch { say(t.geoError) }
  }

  // Демо-препятствия показываются только вместе с демо-местами.
  const obstacles = useMemo(() => [...(isDemo ? DEMO_OBSTACLES : []), ...reports], [isDemo, reports])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return places
      .filter((p) => (!category || p.category === category) && features.every((f) => p.features.includes(f)))
      .filter((p) => !q || `${p.name.kk} ${p.name.ru}`.toLowerCase().includes(q))
      .map((p) => ({ ...p, meters: distance(origin, p) }))
      .sort((a, b) => a.meters - b.meters)
  }, [places, category, features, query, origin])

  const describe = (p: Place & { meters?: number }) =>
    `${p.source === 'demo' ? `${t.demo}. ` : ''}${p.name[lang]}, ${formatDistance(t, p.meters ?? distance(origin, p))}${position ? `, ${t.dirs[direction(position, p)]}` : ''}.${p.address ? ` ${p.address}.` : ''}`

  // Голосовой поиск: пока на карте демо-данные, сначала предлагаем загрузить настоящие.
  const pendingFind = useRef<{ category: Category; route: boolean } | null>(null)

  const finishFind = (list: Place[], from: Point) => {
    const wanted = pendingFind.current
    if (!wanted) return
    pendingFind.current = null
    const nearest = list.filter((p) => p.category === wanted.category)
      .sort((a, b) => distance(from, a) - distance(from, b))[0]
    if (!nearest) return say(t.nothing)
    setDestination(nearest)
    say(`${describe({ ...nearest, meters: distance(from, nearest) })} ${nearest.source === 'demo' ? t.demoData : t.osmData}`)
    if (wanted.route) go('navigation')
  }

  useEffect(() => {
    if (intent?.type !== 'find') return
    pendingFind.current = intent
    setCategory(intent.category)
    setFeatures([])
    setQuery('')
    setIntent(null)
    if (!position && navigator.onLine) setAsking(true)
    else if (isDemo && navigator.onLine) void loadReal(origin)
    else finishFind(places, origin)
  }, [intent])

  // При открытии карты сразу показываем настоящие объекты Алматы, без демо-кнопок.
  useEffect(() => {
    if (isDemo && navigator.onLine && intent?.type !== 'find') void loadReal(origin, true)
  }, [])

  const loadReal = async (center = origin, quiet = false) => {
    setLoading(true)
    if (!quiet) say(t.loading)
    try {
      const found = await loadPlaces(center)
      if (found.length) {
        setPlaces(found)
        setDestination(null)
        if (pendingFind.current) finishFind(found, center)
        else say(`${t.found}: ${found.length}. ${t.osmData}`)
      } else {
        pendingFind.current = null
        say(t.nothing)
      }
    } catch {
      pendingFind.current = null
      say(navigator.onLine ? t.osmError : t.offline)
    } finally {
      setLoading(false)
    }
  }

  const locate = async () => {
    setAsking(false)
    try {
      const pos = await currentPosition()
      const here = { lat: pos.coords.latitude, lon: pos.coords.longitude }
      setPosition(here)
      say(`${t.located} ${Math.round(pos.coords.accuracy)} ${t.meters}.`, () => void loadReal(here))
    } catch {
      pendingFind.current = null
      say(t.geoError)
    }
  }

  const decline = () => {
    setAsking(false)
    if (isDemo && navigator.onLine) void loadReal(origin)
    else finishFind(places, origin)
  }

  const markers: Marker[] = [
    ...visible.slice(0, 60).map((p) => ({ ...p, label: p.name[lang], ...STYLE[p.category], kind: destination?.id === p.id ? ('target' as const) : ('place' as const) })),
    ...obstacles.map((o) => ({ ...o, label: t[o.kind], kind: 'obstacle' as const })),
    ...(position ? [{ ...position, id: 'me', label: t.myLocation, kind: 'me' as const }] : []),
  ]

  const select = (p: Place & { meters?: number }) => { setDestination(p); say(describe(p)) }

  return (
    <>
      <Title>{t.map}</Title>
      <p className="warning">{isDemo ? t.demoData : t.osmData}</p>
      {asking
        ? <Confirm question={t.askGeo} onAnswer={(yes) => (yes ? void locate() : decline())} />
        : <button type="button" className="btn btn-primary" disabled={loading} onClick={() => setAsking(true)}>{loading ? t.loading : t.myLocation}</button>}
      <section aria-label={t.myPlaces} className="group">
        <h2 className="px-4 pt-3 font-bold">{t.myPlaces}</h2>
        {myPlaces.length ? (
          <ul>
            {myPlaces.map((m) => (
              <li key={m.id} className="flex items-center gap-2 border-b border-line px-3 py-2">
                <button type="button" className="btn btn-primary min-w-0 flex-1 !justify-start !text-left"
                  onClick={() => { setDestination(myPlaceToPlace(m)); say(m.name); go('navigation') }}>
                  {m.name} · {formatDistance(t, distance(origin, m))}
                </button>
                <button type="button" className="chip" aria-label={`${t.deletePlace}: ${m.name}`} onClick={() => { removePlace(m.id); say(t.placeDeleted) }}>{t.deletePlace}</button>
              </li>
            ))}
          </ul>
        ) : <p className="note px-4">{t.noPlaces}</p>}
        <p className="px-4 pt-2 font-semibold">{t.saveHere}</p>
        <div className="seg">
          {(['home', 'work', 'clinic'] as const).map((k) => (
            <button key={k} type="button" className="chip" onClick={() => void save(k)}>{t[`pk_${k}`]}</button>
          ))}
        </div>
        <form className="flex gap-2 px-3 pb-3" onSubmit={(e) => { e.preventDefault(); void save('custom') }}>
          <input aria-label={t.customName} placeholder={t.customName} value={customName} maxLength={40}
            onChange={(e) => setCustomName(e.target.value)} className="field min-w-0 flex-1" />
          <button type="submit" className="chip">{t.saveHere}</button>
        </form>
      </section>

      {!voiceMode && <>
      <button type="button" className="btn" disabled={loading} onClick={() => void loadReal()}>{t.loadOsm}</button>

      <form role="search" className="flex gap-2" onSubmit={(e) => { e.preventDefault(); say(visible.length ? `${t.found}: ${visible.length}. ${describe(visible[0])}` : t.nothing) }}>
        <input type="search" aria-label={t.searchPlaceholder} placeholder={t.searchPlaceholder} value={query} onChange={(e) => setQuery(e.target.value)}
          className="min-w-0 flex-1 field" />
        <button type="submit" className="btn !w-auto">{t.search}</button>
      </form>

      <button type="button" className="btn" aria-pressed={listening} onClick={() => startListening((raw) => {
        // «Аптека» — поиск по категории, иначе по названию.
        if (parseCommand(raw).type !== 'unknown') return void handleText(raw)
        const q = raw.replace(/[.?!]/g, '').trim()
        setCategory(null)
        setQuery(q)
        const n = places.filter((p) => `${p.name.kk} ${p.name.ru}`.toLowerCase().includes(q.toLowerCase())).length
        say(n ? `${q}. ${t.found}: ${n}` : `${q}. ${t.nothing}`)
      })}>{listening ? t.listening : t.voiceSearch}</button>

      <div role="group" aria-label={t.search} className="flex flex-wrap gap-2">
        {[null, ...CATEGORY_LIST].map((c) => (
          <button key={c ?? 'all'} type="button" className="chip" aria-pressed={category === c} onClick={() => setCategory(c)}>
            {c ? categoryLabel(t, c) : t.all}
          </button>
        ))}
      </div>

      <details className="panel">
        <summary className="cursor-pointer py-1 font-bold">{t.access}{features.length ? ` (${features.length})` : ''}</summary>
        <div className="group mt-2">
          {FEATURES.map((f) => (
            <Toggle key={f} label={t[f]} value={features.includes(f)}
              onChange={(on) => setFeatures((prev) => (on ? [...prev, f] : prev.filter((x) => x !== f)))} />
          ))}
          <p className="note p-3">{t.accessNote}</p>
        </div>
      </details>

      {!position && <p>{t.fromCenter}</p>}
      <TileMap key={recenter} tall={tall} center={destination ?? origin} markers={markers} labels={{ map: t.map, zoomIn: t.zoomIn, zoomOut: t.zoomOut }}
        onSelect={(id) => { const p = visible.find((x) => x.id === id); if (p) select(p) }} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="chip" aria-pressed={tall} onClick={() => setTall((v) => !v)}>{tall ? t.shrink : t.expand}</button>
        <button type="button" className="chip" onClick={() => { setDestination(null); setRecenter((n) => n + 1) }}>{t.centerMe}</button>
      </div>
      </>}

      {destination && (
        <div className="panel border-2 border-teal">
          <h2 className="text-xl font-bold">{destination.name[lang]}</h2>
          <p>{categoryLabel(t, destination.category)} · {formatDistance(t, distance(origin, destination))} · {destination.source === 'demo' ? t.demo : 'OpenStreetMap'}</p>
          <p>{destination.features.length ? destination.features.map((f) => t[f]).join(', ') : t.unknownAccess}</p>
          {destination.address && <p>{t.address}: {destination.address}</p>}
          {destination.hours && <p>{t.hours}: {destination.hours}</p>}
          <div className="mt-3 grid gap-2">
            {destination.phone && <a className="btn" href={`tel:${destination.phone.split(';')[0].replace(/[^\d+]/g, '')}`}>{t.phoneLabel}: {destination.phone.split(';')[0]}</a>}
            <button type="button" className="btn" onClick={() => say(`${describe(destination)} ${destination.features.length ? destination.features.map((f) => t[f]).join(', ') : t.unknownAccess}.`)}>{t.listen_}</button>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => go('navigation')}>{t.routeTo}</button>
        </div>
      )}

      <h2 className="text-xl font-bold">{t.found}: {visible.length}</h2>
      <ul className="grid gap-2">
        {visible.slice(0, 20).map((p) => (
          <li key={p.id}>
            <button type="button" className="btn !flex-col !items-start !text-left" aria-pressed={destination?.id === p.id} onClick={() => select(p)}>
              <span>{p.name[lang]}</span>
              <span className="text-base font-normal">
                {categoryLabel(t, p.category)}, {formatDistance(t, p.meters)}{p.source === 'demo' ? `, ${t.demo}` : ''}. {p.features.length ? p.features.map((f) => t[f]).join(', ') : t.unknownAccess}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <h2 className="text-xl font-bold">{t.obstacleList}</h2>
      <ul className="grid gap-2">
        {obstacles.map((o) => (
          <li key={o.id} className="warning">
            {t[o.kind]} — {formatDistance(t, distance(origin, o))}, {t.unverified}{o.source === 'demo' ? `, ${t.demo}` : `, ${o.date}`}
          </li>
        ))}
      </ul>
      <select aria-label={t.obstacleList} value={kind} onChange={(e) => setKind(e.target.value as ObstacleKind)}
        className="field">
        {KINDS.map((k) => <option key={k} value={k}>{t[k]}</option>)}
      </select>
      <button type="button" className="btn btn-warn" onClick={async () => {
        try {
          // Отметка ставится только по свежим координатам, а не по демо-центру.
          const pos = await currentPosition()
          app.addReport({ id: `u-${Date.now()}`, kind, source: 'user', date: new Date().toLocaleDateString('ru-RU'), lat: pos.coords.latitude, lon: pos.coords.longitude })
          say(t.reported)
        } catch { say(t.geoError) }
      }}>{t.report}</button>
      {reports.length > 0 && <button type="button" className="btn" onClick={() => { app.clearReports(); say(t.saved) }}>{t.removeReports}</button>}
    </>
  )
}
