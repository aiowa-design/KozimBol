import type { Lang } from '../i18n.ts'

const synth = () => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null)

const findVoice = (lang: Lang) => synth()?.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang))

export const hasKazakhVoice = () => Boolean(findVoice('kk'))
export const voicesLoaded = () => (synth()?.getVoices().length ?? 0) > 0

// Если казахского голоса нет, приближаем буквы к русским, чтобы русский голос их не пропускал.
const KK_TO_RU: Record<string, string> = { ә: 'а', ғ: 'г', қ: 'к', ң: 'н', ө: 'о', ұ: 'у', ү: 'у', һ: 'х', і: 'и' }
const approximate = (s: string) =>
  s.replace(/[әғқңөұүһі]/gi, (c) => {
    const r = KK_TO_RU[c.toLowerCase()]
    return c === c.toLowerCase() ? r : r.toUpperCase()
  })

let token = 0
let player: HTMLAudioElement | null = null
let cloudPausedUntil = 0
const cache = new Map<string, string>()
const SILENCE = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA=='

// Телефоны разрешают звук только после касания: «разблокируем» плеер при первом нажатии.
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => {
    player ??= new Audio()
    if (player.paused) {
      player.src = SILENCE
      void player.play().catch(() => {})
    }
  }, { once: true, capture: true })
}

export function stopSpeaking() {
  token++
  synth()?.cancel()
  player?.pause()
}

async function cloudAudio(text: string, voice: string): Promise<string> {
  const key = `${voice}|${text}`
  const hit = cache.get(key)
  if (hit) return hit
  const res = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text, voice }),
    signal: AbortSignal.timeout(9000),
  })
  if (!res.ok) throw new Error(`TTS ${res.status}`)
  const url = `data:audio/wav;base64,${((await res.json()) as { audio: string }).audio}`
  if (cache.size >= 60) cache.delete(cache.keys().next().value!)
  cache.set(key, url)
  return url
}

/** Казахская речь — через серверный синтез; если он недоступен, голосом устройства. */
export function speakText(text: string, lang: Lang, rate: number, voice: string, onEnd?: () => void) {
  stopSpeaking()
  const mine = token
  if (lang !== 'kk' || voice === 'device' || !navigator.onLine || Date.now() < cloudPausedUntil) {
    return speakOnDevice(text, lang, rate, onEnd)
  }
  void (async () => {
    let url: string
    try {
      url = await cloudAudio(text, voice)
    } catch {
      if (mine !== token) return
      // Квота или сеть: минуту не пробуем снова, чтобы подсказки не задерживались.
      cloudPausedUntil = Date.now() + 60000
      return speakOnDevice(text, lang, rate, onEnd)
    }
    if (mine !== token) return
    try {
      player ??= new Audio()
      player.onended = () => mine === token && onEnd?.()
      player.src = url
      player.playbackRate = rate
      await player.play()
    } catch {
      // Например, браузер запретил звук до первого касания — это не повод отключать озвучку.
      if (mine === token) speakOnDevice(text, lang, rate, onEnd)
    }
  })()
}

function speakOnDevice(text: string, lang: Lang, rate: number, onEnd?: () => void) {
  const s = synth()
  if (!s) return onEnd?.()
  const mine = token
  const voice = findVoice(lang)
  const fallback = lang === 'kk' && !voice && voicesLoaded()
  const u = new SpeechSynthesisUtterance(fallback ? approximate(text) : text)
  const chosen = voice ?? (fallback ? findVoice('ru') : undefined)
  if (chosen) u.voice = chosen
  u.lang = chosen?.lang ?? (lang === 'kk' ? 'kk-KZ' : 'ru-RU')
  u.rate = rate
  let done = false
  const finish = () => {
    if (done || mine !== token) return
    done = true
    onEnd?.()
  }
  u.onend = finish
  u.onerror = finish
  // В некоторых браузерах onend не срабатывает.
  if (onEnd) setTimeout(finish, 2000 + (text.length * 110) / rate)
  s.speak(u)
}

// ---------- Распознавание речи ----------
type Recognition = {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  abort(): void
}

const recognitionClass = (): (new () => Recognition) | undefined => {
  const w = window as unknown as Record<string, new () => Recognition>
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

let active: Recognition | null = null

export type ListenError = 'unsupported' | 'denied' | 'nothing'

export function listen(lang: Lang, onText: (t: string) => void, onError: (e: ListenError) => void, onEnd: () => void) {
  const Cls = recognitionClass()
  if (!Cls) {
    onError('unsupported')
    onEnd()
    return
  }
  cancelListening()
  stopSpeaking() // микрофон не должен слышать собственный голос приложения
  const rec = new Cls()
  rec.lang = lang === 'kk' ? 'kk-KZ' : 'ru-RU'
  rec.interimResults = false
  rec.maxAlternatives = 1
  let answered = false
  rec.onresult = (e) => {
    answered = true
    onText(e.results[0][0].transcript)
  }
  rec.onerror = (e) => {
    if (e.error === 'aborted') return
    answered = true
    onError(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'denied' : 'nothing')
  }
  rec.onend = () => {
    if (active !== rec) return
    active = null
    if (!answered) onError('nothing')
    onEnd()
  }
  active = rec
  try {
    rec.start()
  } catch {
    active = null
    onError('nothing')
    onEnd()
  }
}

export function cancelListening() {
  const rec = active
  active = null
  rec?.abort()
}
