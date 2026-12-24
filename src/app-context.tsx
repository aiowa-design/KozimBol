import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { dict, type Lang, type T } from './i18n.ts'
import { parseCommand, type Category, type Command, type Page, type PlaceKind, type VisionMode } from './lib/commands.ts'
import { browserRecognition, cancelListening, hasKazakhVoice, listen, prefetchSpeech, speakText, stopSpeaking, voicesLoaded } from './lib/speech.ts'
import { health, NotConfigured, understand, type Health } from './lib/api.ts'
import { currentPosition, DEMO_CENTER, type Point } from './lib/geo.ts'
import { vibratePattern } from './lib/native.ts'
import { deleteCloud, readCloud, signIn, signOutCloud, watchUser, writeCloud, type CloudUser } from './lib/cloud.ts'
import { mergeCloud, pickSynced } from './lib/sync.ts'
import { DEMO_PLACES, type Obstacle, type Place } from './data/places.ts'

export type Settings = {
  lang: Lang
  voice: boolean
  kkVoice: 'Kore' | 'Aoede' | 'Charon' | 'Puck' | 'device'
  rate: number
  size: 'normal' | 'large' | 'xlarge'
  contrast: boolean
  theme: Theme
  simple: boolean
  vibration: boolean
  phone: string
  /** Распознавание речи через сервер (Gemini); иначе — браузером. */
  smartVoice: boolean
  /** После ответа помощник ещё несколько секунд слушает следующую команду. */
  dialog: boolean
  onboarded: boolean
  lastMode: VisionMode
  fall: boolean
  tgChatId: string
  tgSig: string
  tgName: string
  userName: string
}

export type MyPlace = Point & { id: string; kind: PlaceKind; name: string }
export const myPlaceToPlace = (m: MyPlace): Place => ({
  id: `mine-${m.id}`, lat: m.lat, lon: m.lon, category: 'public', name: { kk: m.name, ru: m.name }, features: [], source: 'mine',
})

export type Theme = 'light' | 'dark' | 'yellow' | 'onyellow' | 'blue' | 'max'
export const THEMES: Theme[] = ['light', 'dark', 'yellow', 'onyellow', 'blue', 'max']
const THEME_BG: Record<Theme, string> = { light: '#ffffff', dark: '#121a1c', yellow: '#000000', onyellow: '#ffe600', blue: '#0b1f4a', max: '#000000' }

const DEFAULTS: Settings = { lang: 'kk', voice: true, kkVoice: 'Kore', rate: 1, size: 'normal', contrast: false, theme: 'light', simple: false, vibration: true, phone: '',
  smartVoice: true, dialog: true, onboarded: false, lastMode: 'front', fall: false, tgChatId: '', tgSig: '', tgName: '', userName: '' }

function load<V>(key: string, fallback: V): V {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as V) : fallback
  } catch {
    return fallback
  }
}
function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* хранилище недоступно — настройки действуют до перезагрузки */
  }
}

export type Intent =
  | { type: 'vision'; mode: VisionMode; detail?: boolean }
  | { type: 'find'; category: Category; route: boolean }

type Confirm = (answer: boolean) => void

/** Промежуточные фразы («анализирую…», «ищу…»): после них диалог не продолжается, ждём сам ответ. */
function isStatus(text: string, tt: T) {
  return [tt.cameraOn, tt.analyzing, tt.slowAnswer, tt.loading, tt.listening].includes(text) || text.startsWith(tt.located)
}

function useAppState() {
  const [settings, setSettings] = useState<Settings>(() => {
    const saved = load<Partial<Settings>>('kb-settings', {})
    // Старый переключатель «максимальный контраст» превращается в тему.
    return { ...DEFAULTS, ...saved, theme: saved.theme ?? (saved.contrast ? 'max' : 'light') }
  })
  const [page, setPage] = useState<Page>(() => pageFromHash())
  const [announcement, setAnnouncement] = useState('')
  const [listening, setListening] = useState(false)
  const [intent, setIntent] = useState<Intent | null>(null)
  const [online, setOnline] = useState(() => navigator.onLine)
  // Карта и навигация
  const [places, setPlaces] = useState<Place[]>(DEMO_PLACES)
  const [position, setPosition] = useState<Point | null>(null)
  const [destination, setDestination] = useState<Place | null>(null)
  const [reports, setReports] = useState<Obstacle[]>(() => load('kb-reports', []))
  const [myPlaces, setMyPlaces] = useState<MyPlace[]>(() => load('kb-myplaces', []))
  const [server, setServer] = useState<Health | null>(null)
  const serverRef = useRef<Health | null>(null)
  serverRef.current = server
  const myPlacesRef = useRef(myPlaces)
  myPlacesRef.current = myPlaces
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(null)
  const cloudReady = useRef(false) // запись в аккаунт — только после первого чтения, чтобы не затереть данные

  const t: T = dict[settings.lang]
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const lastSpoken = useRef('')
  const confirmRef = useRef<Confirm | null>(null)
  const pageRef = useRef(page)
  pageRef.current = page
  const listeningRef = useRef(false)
  // Режим диалога: после голосовой команды первый содержательный ответ заканчивается
  // повторным прослушиванием. Время, до которого ждём такой ответ (0 — не ждём).
  const followUntil = useRef(0)
  const followUp = useRef<() => void>(() => {})

  /** Всегда обновляет live-область; вслух говорит, только если включено сопровождение. */
  const say = useCallback((text: string, onEnd?: () => void) => {
    const s = settingsRef.current
    lastSpoken.current = text
    // При включённом голосе live-область пуста, иначе экранный диктор повторит ту же фразу.
    setAnnouncement(s.voice ? '' : text)
    let done = onEnd
    if (s.voice && s.dialog && Date.now() < followUntil.current && !isStatus(text, dict[s.lang])) {
      followUntil.current = 0
      const at = pageRef.current
      done = () => {
        onEnd?.()
        // Слушаем, только если пользователь остался на той же странице и никто другой уже не слушает.
        setTimeout(() => {
          if (pageRef.current === at && !listeningRef.current && !confirmRef.current) followUp.current()
        }, 350)
      }
    }
    if (s.voice) speakText(text, s.lang, s.rate, s.kkVoice, done)
    else if (onEnd) setTimeout(onEnd, 300)
  }, [])

  const vibrate = useCallback((pattern: number | number[]) => {
    if (settingsRef.current.vibration) vibratePattern(pattern)
  }, [])

  const update = useCallback((patch: Partial<Settings>) => {
    const next = { ...settingsRef.current, ...patch }
    settingsRef.current = next
    setSettings(next)
    save('kb-settings', next)
  }, [])

  const go = useCallback((p: Page) => {
    location.hash = p === 'home' ? '/' : `/${p}`
  }, [])

  const setLang = useCallback(
    (lang: Lang) => {
      update({ lang })
      let msg = lang === 'kk' ? 'Қазақ тілі таңдалды.' : 'Выбран русский язык.'
      if (lang === 'kk' && settingsRef.current.kkVoice === 'device' && voicesLoaded() && !hasKazakhVoice()) msg += ` ${dict.kk.noKkVoice}`
      say(msg)
    },
    [say, update],
  )

  const addReport = useCallback((o: Obstacle) => {
    setReports((prev) => {
      const next = [...prev, o]
      save('kb-reports', next)
      return next
    })
  }, [])
  const saveMyPlaces = useCallback((next: MyPlace[]) => {
    myPlacesRef.current = next
    setMyPlaces(next)
    save('kb-myplaces', next)
  }, [])

  /** Сохраняет текущее место. Для дома/работы/поликлиники заменяет прежнюю запись. */
  const savePlace = useCallback(async (kind: PlaceKind, name?: string) => {
    const tt = dict[settingsRef.current.lang]
    const pos = await currentPosition()
    const here = { lat: pos.coords.latitude, lon: pos.coords.longitude }
    setPosition(here)
    const label = (kind === 'custom' ? name?.trim() : '') || tt[`pk_${kind}`]
    const keep = myPlacesRef.current.filter((m) => (kind === 'custom' ? m.name.toLowerCase() !== label.toLowerCase() : m.kind !== kind))
    saveMyPlaces([...keep, { id: String(Date.now()), kind, name: label, ...here }])
    return label
  }, [saveMyPlaces])
  const removePlace = useCallback((id: string) => saveMyPlaces(myPlacesRef.current.filter((m) => m.id !== id)), [saveMyPlaces])
  const findMyPlace = (kind?: PlaceKind, name?: string) => {
    const list = myPlacesRef.current
    if (name) return list.find((m) => m.name.toLowerCase() === name.toLowerCase())
    return list.find((m) => m.kind === kind)
  }

  // ---------- Аккаунт ----------
  const pullCloud = useCallback(async (user: CloudUser) => {
    cloudReady.current = false
    const cloud = await readCloud(user.uid)
    const merged = mergeCloud(settingsRef.current, myPlacesRef.current, cloud)
    settingsRef.current = merged.settings
    setSettings(merged.settings)
    save('kb-settings', merged.settings)
    saveMyPlaces(merged.places as MyPlace[])
    await writeCloud(user.uid, { settings: pickSynced(merged.settings), places: merged.places })
    cloudReady.current = true
  }, [saveMyPlaces])

  useEffect(() => watchUser((u) => {
    setCloudUser(u)
    if (u) void pullCloud(u).catch(() => {})
    else cloudReady.current = false
  }), [pullCloud])

  const login = useCallback(async () => {
    const u = await signIn()
    setCloudUser(u)
    await pullCloud(u)
    return u
  }, [pullCloud])
  const logout = useCallback(async () => {
    cloudReady.current = false
    await signOutCloud()
    setCloudUser(null)
  }, [])
  const eraseCloud = useCallback(async () => {
    if (!cloudUser) return
    cloudReady.current = false
    await deleteCloud(cloudUser.uid)
    setCloudUser(null)
  }, [cloudUser])

  const clearReports = useCallback(() => {
    setReports([])
    save('kb-reports', [])
  }, [])

  const lastVision = useRef<VisionMode | null>(null)
  const run = useCallback(
    async (command: Command, raw: string, reply: (text: string) => void, fromAi = false): Promise<void> => {
      const tt = dict[settingsRef.current.lang]
      const confirm = confirmRef.current
      if (confirm && (command.type === 'yes' || command.type === 'no')) return confirm(command.type === 'yes')
      switch (command.type) {
        case 'vision':
          lastVision.current = command.mode
          setIntent({ type: 'vision', mode: command.mode })
          return go('camera')
        case 'detail':
          setIntent({ type: 'vision', mode: lastVision.current ?? settingsRef.current.lastMode, detail: true })
          return go('camera')
        case 'goPlace': {
          const m = findMyPlace(command.kind, command.name)
          if (!m) return reply(tt.placeMissing)
          setDestination(myPlaceToPlace(m))
          reply(m.name)
          return go('navigation')
        }
        case 'savePlace':
          try {
            const label = await savePlace(command.kind, command.name)
            return reply(`${label}: ${tt.placeSaved}.`)
          } catch {
            return reply(tt.geoError)
          }
        case 'mark':
          try {
            const pos = await currentPosition()
            addReport({ id: `u-${Date.now()}`, kind: 'temporary', source: 'user', date: new Date().toLocaleDateString('ru-RU'), lat: pos.coords.latitude, lon: pos.coords.longitude })
            return reply(tt.reported)
          } catch {
            return reply(tt.geoError)
          }
        case 'mode':
          update({ simple: command.mode === 'voice' })
          reply(command.mode === 'voice' ? tt.modeVoiceOn : tt.modeScreenOn)
          return go('home')
        case 'theme':
          update({ theme: command.theme })
          return reply(tt[`th_${command.theme}`])
        case 'rate': {
          const r = Math.round(Math.min(1.8, Math.max(0.6, settingsRef.current.rate + (command.dir === 'faster' ? 0.2 : -0.2))) * 10) / 10
          update({ rate: r })
          return reply(tt.rateChanged)
        }
        case 'tutorial':
          update({ onboarded: false })
          return
        case 'ok':
          window.dispatchEvent(new Event('kb-ok'))
          return
        case 'find':
          setIntent({ type: 'find', category: command.category, route: command.route })
          return go('map')
        case 'go':
          reply(command.page === 'home' ? tt.home : tt[command.page])
          return go(command.page)
        case 'lang':
          return setLang(command.lang)
        case 'help':
          return reply(tt.help)
        case 'repeat':
          return say(lastSpoken.current || tt.help)
        case 'stop':
          stopSpeaking()
          window.dispatchEvent(new Event('kb-stop'))
          return
        default:
          if (fromAi || !serverRef.current?.ai) return reply(navigator.onLine ? tt.notUnderstood : tt.offline)
          try {
            // Свободную фразу понимает модель: либо выбирает команду, либо отвечает сама.
            const res = await understand(raw, settingsRef.current.lang, myPlacesRef.current.map((m) => m.name))
            if (res.command) return run(res.command, raw, reply, true)
            reply(res.answer || tt.notUnderstood)
          } catch (e) {
            reply(e instanceof NotConfigured || navigator.onLine ? tt.notUnderstood : tt.offline)
          }
      }
    },
    [go, say, setLang, update, savePlace, addReport],
  )

  const handleText = useCallback(
    (raw: string, reply: (text: string) => void = say) => run(parseCommand(raw), raw, reply),
    [run, say],
  )

  const startListening = useCallback(
    (onHeard?: (raw: string) => void, opts: { dialog?: boolean; followUp?: boolean } = {}) => {
      const tt = dict[settingsRef.current.lang]
      setListening(true)
      listeningRef.current = true
      followUntil.current = 0
      vibrate(60)
      const s = settingsRef.current
      // Серверное распознавание — если оно включено и есть на сервере, или если браузер сам не умеет.
      const cloud = Boolean(serverRef.current?.stt) && (s.smartVoice || !browserRecognition())
      listen(
        s.lang,
        (raw) => {
          // Ответ на эту команду закончится новым прослушиванием (если режим диалога включён).
          if (s.dialog && opts.dialog !== false) followUntil.current = Date.now() + 20000
          return onHeard ? onHeard(raw) : void handleText(raw)
        },
        // В диалоге тишина — просто конец разговора, без сообщений об ошибке.
        (err) => opts.followUp ? undefined : say(err === 'unsupported' ? tt.micUnsupported : err === 'denied' ? tt.micDenied : err === 'failed' ? tt.micFailed : tt.notHeard),
        () => {
          listeningRef.current = false
          setListening(false)
        },
        cloud,
        opts.followUp ? { requireSpeech: true, noSpeechMs: 6000 } : {},
      )
    },
    [handleText, say, vibrate],
  )
  followUp.current = () => startListening(undefined, { followUp: true })

  const stopListening = useCallback(() => {
    followUntil.current = 0
    cancelListening()
    listeningRef.current = false
    setListening(false)
  }, [])

  useEffect(() => {
    const onHash = () => {
      cancelListening()
      listeningRef.current = false
      setListening(false)
      setPage(pageFromHash())
    }
    const onOnline = () => {
      setOnline(true)
      say(dict[settingsRef.current.lang].online)
    }
    const onOffline = () => {
      setOnline(false)
      say(dict[settingsRef.current.lang].offline)
    }
    window.addEventListener('hashchange', onHash)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    window.speechSynthesis?.getVoices()
    // Браузер может заблокировать звук до первого нажатия; тогда есть кнопка на главном экране.
    void health().then(setServer)
    // При первом запуске говорит обучение; дальше — только короткое приветствие.
    if (settingsRef.current.onboarded) say(dict[settingsRef.current.lang].ready)
    return () => {
      window.removeEventListener('hashchange', onHash)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [say])

  // Частые казахские фразы заранее озвучиваем и сохраняем на телефоне (медленно, по одной).
  useEffect(() => {
    if (!server?.ai || settings.lang !== 'kk' || !settings.voice || settings.kkVoice === 'device') return
    const tt = dict.kk
    const t = setTimeout(() => void prefetchSpeech([tt.ready, tt.notHeard, tt.micFailed, tt.cameraOn, tt.analyzing, tt.loading,
      tt.arrived, tt.offRoute, tt.fallAsk, tt.fallCancelled, tt.slowAnswer, tt.notUnderstood, tt.offline], settings.kkVoice), 8000)
    return () => clearTimeout(t)
  }, [server, settings.lang, settings.voice, settings.kkVoice])

  // Изменения настроек и мест сохраняются в аккаунт с небольшой задержкой.
  const syncedJson = JSON.stringify(pickSynced(settings))
  useEffect(() => {
    if (!cloudUser || !cloudReady.current) return
    const id = setTimeout(() => {
      void writeCloud(cloudUser.uid, { settings: pickSynced(settingsRef.current), places: myPlacesRef.current }).catch(() => {})
    }, 1500)
    return () => clearTimeout(id)
  }, [syncedJson, myPlaces, cloudUser])

  useEffect(() => {
    const root = document.documentElement
    root.lang = settings.lang
    root.dataset.size = settings.size
    root.dataset.theme = settings.theme
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', THEME_BG[settings.theme])
  }, [settings])

  return useMemo(
    () => ({
      settings, update, t, lang: settings.lang, setLang, page, go, say, vibrate, announcement, online,
      listening, startListening, stopListening, handleText, confirmRef, intent, setIntent,
      places, setPlaces, position, setPosition, origin: position ?? DEMO_CENTER,
      destination, setDestination, reports, addReport, clearReports,
      myPlaces, savePlace, removePlace, server, lastVision,
      cloudUser, login, logout, eraseCloud,
    }),
    [settings, update, t, setLang, page, go, say, vibrate, announcement, online, listening, startListening,
      stopListening, handleText, intent, places, position, destination, reports, addReport, clearReports,
      myPlaces, savePlace, removePlace, server, cloudUser, login, logout, eraseCloud],
  )
}

function pageFromHash(): Page {
  const p = location.hash.replace(/^#\/?/, '')
  return (['camera', 'map', 'assistant', 'navigation', 'profile'] as const).find((x) => x === p) ?? 'home'
}

const Ctx = createContext<ReturnType<typeof useAppState> | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const value = useAppState()
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useApp() {
  const v = useContext(Ctx)
  if (!v) throw new Error('AppProvider missing')
  return v
}
