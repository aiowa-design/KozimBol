import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { dict, type Lang, type T } from './i18n.ts'
import { parseCommand, type Category, type Command, type Page, type VisionMode } from './lib/commands.ts'
import { cancelListening, hasKazakhVoice, listen, speakText, stopSpeaking, voicesLoaded } from './lib/speech.ts'
import { askAssistant, NotConfigured } from './lib/api.ts'
import { DEMO_CENTER, type Point } from './lib/geo.ts'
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
}

export type Theme = 'light' | 'dark' | 'yellow' | 'onyellow' | 'blue' | 'max'
export const THEMES: Theme[] = ['light', 'dark', 'yellow', 'onyellow', 'blue', 'max']
const THEME_BG: Record<Theme, string> = { light: '#ffffff', dark: '#121a1c', yellow: '#000000', onyellow: '#ffe600', blue: '#0b1f4a', max: '#000000' }

const DEFAULTS: Settings = { lang: 'kk', voice: true, kkVoice: 'Kore', rate: 1, size: 'normal', contrast: false, theme: 'light', simple: false, vibration: true, phone: '' }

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
  | { type: 'vision'; mode: VisionMode }
  | { type: 'find'; category: Category; route: boolean }

type Confirm = (answer: boolean) => void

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

  const t: T = dict[settings.lang]
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const lastSpoken = useRef('')
  const confirmRef = useRef<Confirm | null>(null)

  /** Всегда обновляет live-область; вслух говорит, только если включено сопровождение. */
  const say = useCallback((text: string, onEnd?: () => void) => {
    const s = settingsRef.current
    lastSpoken.current = text
    // При включённом голосе live-область пуста, иначе экранный диктор повторит ту же фразу.
    setAnnouncement(s.voice ? '' : text)
    if (s.voice) speakText(text, s.lang, s.rate, s.kkVoice, onEnd)
    else if (onEnd) setTimeout(onEnd, 300)
  }, [])

  const vibrate = useCallback((pattern: number | number[]) => {
    if (settingsRef.current.vibration) navigator.vibrate?.(pattern)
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
  const clearReports = useCallback(() => {
    setReports([])
    save('kb-reports', [])
  }, [])

  const run = useCallback(
    async (command: Command, raw: string, reply: (text: string) => void) => {
      const tt = dict[settingsRef.current.lang]
      const confirm = confirmRef.current
      if (confirm && (command.type === 'yes' || command.type === 'no')) return confirm(command.type === 'yes')
      switch (command.type) {
        case 'vision':
          setIntent({ type: 'vision', mode: command.mode })
          return go('camera')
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
          try {
            reply((await askAssistant(raw, settingsRef.current.lang)).text)
          } catch (e) {
            reply(e instanceof NotConfigured || navigator.onLine ? tt.notUnderstood : tt.offline)
          }
      }
    },
    [go, say, setLang],
  )

  const handleText = useCallback(
    (raw: string, reply: (text: string) => void = say) => run(parseCommand(raw), raw, reply),
    [run, say],
  )

  const startListening = useCallback(
    (onHeard?: (raw: string) => void) => {
      const tt = dict[settingsRef.current.lang]
      setListening(true)
      vibrate(60)
      listen(
        settingsRef.current.lang,
        (raw) => (onHeard ? onHeard(raw) : void handleText(raw)),
        (err) => say(err === 'unsupported' ? tt.micUnsupported : err === 'denied' ? tt.micDenied : tt.notHeard),
        () => setListening(false),
      )
    },
    [handleText, say, vibrate],
  )

  const stopListening = useCallback(() => {
    cancelListening()
    setListening(false)
  }, [])

  useEffect(() => {
    const onHash = () => {
      cancelListening()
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
    if (pageFromHash() === 'home') say(dict[settingsRef.current.lang][settingsRef.current.simple ? 'simpleWelcome' : 'welcome'])
    return () => {
      window.removeEventListener('hashchange', onHash)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [say])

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
    }),
    [settings, update, t, setLang, page, go, say, vibrate, announcement, online, listening, startListening,
      stopListening, handleText, intent, places, position, destination, reports, addReport, clearReports],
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
