// Мост к нативным возможностям. В браузере — веб-API, в приложении Capacitor — его плагины.
// Плагины берём из window.Capacitor, поэтому сайт работает и без установленного Capacitor.

type Plugins = {
  Haptics?: { vibrate(o: { duration: number }): Promise<void> }
  TextToSpeech?: { speak(o: { text: string; lang: string; rate: number }): Promise<void>; stop(): Promise<void> }
  Emergency?: { call(o: { number: string }): Promise<void>; sms(o: { number: string; text: string }): Promise<void> }
}
type Cap = {
  isNativePlatform?: () => boolean
  getPlatform?: () => string
  Plugins?: Plugins
  registerPlugin?: (name: string) => unknown
  // Есть в мосте Capacitor, даже когда на странице нет @capacitor/core (наш сайт открыт через server.url).
  nativePromise?: (plugin: string, method: string, options?: unknown) => Promise<unknown>
  PluginHeaders?: { name: string; methods: { name: string }[] }[]
}

const cap = (): Cap | undefined => (typeof window !== 'undefined' ? (window as unknown as { Capacitor?: Cap }).Capacitor : undefined)
export const isNative = () => {
  const c = cap()
  return Boolean(c?.isNativePlatform ? c.isNativePlatform() : c?.nativePromise)
}
export const platform = () => cap()?.getPlatform?.() ?? 'web'

/** Плагин Capacitor: готовый объект, если он есть, иначе — тонкая обёртка над мостом по списку методов. */
export const plugin = <K extends keyof Plugins>(name: K): Plugins[K] => {
  if (!isNative()) return undefined
  const c = cap()!
  const ready = c.Plugins?.[name]
  if (ready) return ready
  const header = c.PluginHeaders?.find((h) => h.name === name)
  if (header && c.nativePromise) {
    const call = c.nativePromise
    return Object.fromEntries(header.methods.map((m) => [m.name, (o?: unknown) => call(name, m.name, o ?? {})])) as Plugins[K]
  }
  return c.registerPlugin?.(name) as Plugins[K]
}

// ---------- Звуковые сигналы ----------
let ctx: AudioContext | null = null
/** Общий AudioContext: создаётся и «будится» при касании, иначе iPhone не даёт ни звука, ни записи. */
export function audio() {
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch {
    return null
  }
}
// Браузер разрешает звук только после касания: «будим» аудио при первом жесте.
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => audio(), { once: true, capture: true })
}

export type Beep = 'listen' | 'heard' | 'analyzing' | 'ready' | 'caution' | 'danger' | 'alarm'
const TONES: Record<Beep, [number, number, number][]> = {
  // [частота Гц, начало мс, длительность мс]
  listen: [[660, 0, 90], [880, 110, 110]],
  heard: [[880, 0, 80], [660, 100, 90]],
  analyzing: [[740, 0, 60]],
  ready: [[990, 0, 70]],
  caution: [[620, 0, 140], [620, 220, 140]],
  danger: [[330, 0, 380], [330, 480, 380], [330, 960, 380]],
  alarm: [[880, 0, 250], [660, 300, 250], [880, 600, 250], [660, 900, 250]],
}
export function beep(kind: Beep) {
  const a = audio()
  if (!a) return
  for (const [freq, start, dur] of TONES[kind]) {
    const osc = a.createOscillator()
    const gain = a.createGain()
    osc.frequency.value = freq
    osc.type = kind === 'danger' || kind === 'alarm' ? 'square' : 'sine'
    const t0 = a.currentTime + start / 1000
    gain.gain.setValueAtTime(0.0001, t0)
    gain.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur / 1000)
    osc.connect(gain).connect(a.destination)
    osc.start(t0)
    osc.stop(t0 + dur / 1000 + 0.05)
  }
}

// ---------- Вибрация ----------
/** Возвращает true, если телефон действительно может вибрировать. */
export function canVibrate() {
  return Boolean(plugin('Haptics') || (typeof navigator !== 'undefined' && 'vibrate' in navigator))
}
export function vibratePattern(pattern: number | number[]) {
  const list = typeof pattern === 'number' ? [pattern] : pattern
  const haptics = plugin('Haptics')
  if (haptics) {
    // Чётные элементы — вибрация, нечётные — пауза, как у navigator.vibrate.
    let at = 0
    list.forEach((ms, i) => {
      if (i % 2 === 0) setTimeout(() => void haptics.vibrate({ duration: ms }).catch(() => {}), at)
      at += ms
    })
    return
  }
  navigator.vibrate?.(list)
}

export const DANGER_PATTERN = { none: [80], caution: [120, 120, 120], danger: [500, 150, 500, 150, 500] } as const

// ---------- Экстренная связь ----------
/** Звонок: в приложении Android — сразу, иначе открывается набор номера. */
export async function callNumber(number: string) {
  const em = plugin('Emergency')
  if (em) {
    try { await em.call({ number }); return true } catch { /* нет разрешения — откроем набор */ }
  }
  location.href = `tel:${number}`
  return false
}
/** SMS без участия человека возможно только в приложении Android. */
export async function sendSms(number: string, text: string) {
  const em = plugin('Emergency')
  if (!em) return false
  try { await em.sms({ number, text }); return true } catch { return false }
}
