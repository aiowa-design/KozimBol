import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../app-context.tsx'
import { Confirm, Title } from '../components/ui.tsx'
import { TileMap, type Marker } from '../components/TileMap.tsx'
import { fetchRoute, type Route, type Turn } from '../lib/api.ts'
import { currentPosition, distance, distanceToPath, type Point } from '../lib/geo.ts'
import { formatDistance } from './MapPage.tsx'

export function Navigation() {
  const { t, lang, say, vibrate, go, destination, reports, origin, position, setPosition } = useApp()
  const [mode, setMode] = useState<'idle' | 'ask' | 'loading' | 'live' | 'demo'>(
    // Если реальный пункт уже выбран, сразу предлагаем начать маршрут голосом.
    destination && destination.source !== 'demo' ? 'ask' : 'idle',
  )
  const [route, setRoute] = useState<Route | null>(null)
  const [message, setMessage] = useState('')
  const [demoIndex, setDemoIndex] = useState(0)
  const watch = useRef<number | null>(null)
  const wake = useRef<{ release(): Promise<void> } | null>(null)
  const run = useRef(0)

  const speak = useCallback((text: string, urgent = false) => {
    setMessage(text)
    if (urgent) vibrate([250, 100, 250])
    say(text)
  }, [say, vibrate])

  const halt = useCallback(() => {
    run.current++
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current)
    watch.current = null
    void wake.current?.release().catch(() => {})
    wake.current = null
    setMode('idle')
  }, [])

  useEffect(() => {
    window.addEventListener('kb-stop', halt)
    return () => { window.removeEventListener('kb-stop', halt); halt() }
  }, [halt])

  const turnText = (turn: Turn) =>
    ({ left: t.turnLeft, right: t.turnRight, straight: t.goStraight, back: t.turnBack, arrive: t.arrive })[turn]

  const startLive = async () => {
    if (!destination) return
    const id = ++run.current
    setMode('loading')
    speak(t.building)
    let from: Point
    let r: Route
    try {
      const pos = await currentPosition()
      from = { lat: pos.coords.latitude, lon: pos.coords.longitude }
    } catch {
      if (id === run.current) { setMode('idle'); speak(t.geoError) }
      return
    }
    try {
      r = await fetchRoute(from, destination)
    } catch {
      if (id === run.current) { setMode('idle'); speak(navigator.onLine ? t.routeError : t.offline) }
      return
    }
    if (id !== run.current) return
    setRoute(r)
    setPosition(from)
    setMode('live')
    speak(`${t.routeReady} ${formatDistance(t, r.distance)}. ${t.routeNote}`)
    try {
      wake.current = await (navigator as unknown as { wakeLock?: { request(k: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock?.request('screen') ?? null
    } catch { /* экран может погаснуть */ }

    let next = 0
    let warnedAccuracy = 0
    let warnedOff = 0
    const warned = new Set<string>()
    watch.current = navigator.geolocation.watchPosition(
      (pos) => {
        if (id !== run.current) return
        const here = { lat: pos.coords.latitude, lon: pos.coords.longitude }
        setPosition(here)
        const now = Date.now()
        if (pos.coords.accuracy > 25) {
          if (now - warnedAccuracy > 30000) { warnedAccuracy = now; speak(t.lowAccuracy, true) }
          return
        }
        if (distance(here, destination) < 20) { speak(`${t.arrived}`, true); halt(); return }
        const obstacle = reports.find((o) => !warned.has(o.id) && distance(here, o) < 30)
        if (obstacle) {
          warned.add(obstacle.id)
          speak(`${t.possibleObstacle}: ${t[obstacle.kind]}, ${t.unverified}.`, true)
          return
        }
        if (distanceToPath(here, r.path) > 40) {
          if (now - warnedOff > 20000) { warnedOff = now; speak(t.offRoute, true) }
          return
        }
        const step = r.steps[next]
        if (step && distance(here, step) < 30) {
          next++
          const m = Math.round(distance(here, step) / 5) * 5
          const prefix = m > 5 ? (lang === 'kk' ? `${m} ${t.inMeters} ` : `Через ${m} ${t.inMeters} `) : ''
          speak(`${prefix}${turnText(step.turn)}.`)
        }
      },
      () => speak(t.geoError, true),
      { enableHighAccuracy: true, maximumAge: 1000 },
    )
  }

  const startDemo = () => { halt(); setRoute(null); setDemoIndex(0); setMode('demo'); speak(t.demoSteps[0]) }
  const demoNext = () => {
    const i = demoIndex + 1
    if (i >= t.demoSteps.length) { halt(); return speak(t.navStopped) }
    setDemoIndex(i)
    speak(t.demoSteps[i], i === 3)
  }

  const markers: Marker[] = [
    ...(destination ? [{ ...destination, label: destination.name[lang], kind: 'target' as const }] : []),
    ...(position ? [{ ...position, id: 'me', label: t.myLocation, kind: 'me' as const }] : []),
    ...reports.map((o) => ({ ...o, label: t[o.kind], kind: 'obstacle' as const })),
  ]

  return (
    <>
      <Title>{t.navigation}</Title>
      <p className="warning">{t.safety}</p>
      <div className="panel">
        <h2 className="text-lg font-bold">{t.destination}</h2>
        <p className="text-xl">{destination ? destination.name[lang] : t.chooseDest}</p>
        {destination?.source === 'demo' && <p className="mt-2 font-bold text-warn">{t.needRealPlace}</p>}
      </div>
      {message && <p className="panel border-4 border-teal text-2xl font-extrabold">{message}</p>}
      {mode === 'ask' && <Confirm question={t.askGeo} onAnswer={(yes) => (yes ? void startLive() : setMode('idle'))} />}
      {mode === 'idle' && (
        <>
          {destination && destination.source !== 'demo' && <button type="button" className="btn btn-primary min-h-24" onClick={() => setMode('ask')}>{t.startLive}</button>}
          <button type="button" className="btn" onClick={() => go('map')}>{t.openMap}</button>
          <button type="button" className="btn" onClick={startDemo}>{t.startDemo}</button>
        </>
      )}
      {mode === 'demo' && <button type="button" className="btn btn-primary min-h-24" onClick={demoNext}>{t.nextStep}</button>}
      {(mode === 'demo' || mode === 'live' || mode === 'loading') && (
        <button type="button" className="btn btn-warn" onClick={() => { halt(); speak(t.navStopped) }}>{t.stopNav}</button>
      )}
      {mode !== 'demo' && destination && (
        <TileMap center={position ?? origin} markers={markers} path={route?.path} labels={{ map: t.map, zoomIn: t.zoomIn, zoomOut: t.zoomOut }} />
      )}
    </>
  )
}
