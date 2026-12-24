import type { Lang } from '../i18n.ts'
import { HttpStatus, transcribe } from './api.ts'
import { audio, beep, plugin } from './native.ts'
import { NoSpeech, recordPhrase, setAudioSession } from './recorder.ts'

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
let sttPausedUntil = 0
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
  void plugin('TextToSpeech')?.stop().catch(() => {})
}

// Озвученные фразы храним и в памяти, и в постоянном кэше телефона: повторная фраза
// звучит сразу, без интернета и без расхода лимита Gemini.
const TTS_STORE = 'kozimbol-tts-v1'
const storeKey = (voice: string, text: string) => `/__tts/${encodeURIComponent(voice)}/${encodeURIComponent(text)}`

async function fromStore(voice: string, text: string): Promise<string | null> {
  try {
    const res = await (await caches.open(TTS_STORE)).match(storeKey(voice, text))
    return res ? await res.text() : null
  } catch {
    return null
  }
}

async function toStore(voice: string, text: string, url: string) {
  try {
    await (await caches.open(TTS_STORE)).put(storeKey(voice, text), new Response(url))
  } catch {}
}

async function requestTts(text: string, voice: string): Promise<string> {
  const res = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text, voice }),
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) throw new HttpStatus(res.status)
  return `data:audio/wav;base64,${((await res.json()) as { audio: string }).audio}`
}

async function cloudAudio(text: string, voice: string): Promise<string> {
  const key = `${voice}|${text}`
  const hit = cache.get(key) ?? (await fromStore(voice, text))
  let url = hit
  if (!url) {
    try {
      url = await requestTts(text, voice)
    } catch (e) {
      // Повторяем только обрыв сети. При лимите, ошибке сервера или долгом ожидании сразу
      // говорим голосом телефона: незрячий человек не должен ждать в тишине.
      if (!(e instanceof TypeError)) throw e
      await new Promise((r) => setTimeout(r, 500))
      url = await requestTts(text, voice)
    }
    void toStore(voice, text, url)
  }
  if (cache.size >= 60) cache.delete(cache.keys().next().value!)
  cache.set(key, url)
  return url
}

/** Казахская речь — через серверный синтез; если он недоступен, голосом устройства. */
/** Текст для озвучки: убираем скобки, кавычки, слэши и значки, чтобы голос не читал их вслух. */
export function forSpeech(text: string): string {
  return text
    .replace(/\s*\/\s*/g, ', ') // «Жұмыс / оқу» → «Жұмыс, оқу»
    .replace(/[\\«»„“”"'`()[\]{}<>*_#|~^]/g, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, ' ')
    .replace(/…/g, '.')
    .replace(/\s+([,.!?:;])/g, '$1')
    .replace(/,\s*,/g, ',')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

export function speakText(raw: string, lang: Lang, rate: number, voice: string, onEnd?: () => void) {
  const text = forSpeech(raw)
  stopSpeaking()
  setAudioSession('playback')
  const mine = token
  if (lang !== 'kk' || voice === 'device' || !navigator.onLine || Date.now() < cloudPausedUntil) {
    return speakOnDevice(text, lang, rate, onEnd)
  }
  void (async () => {
    let url: string
    try {
      url = await cloudAudio(text, voice)
    } catch (e) {
      // Лимит обычно дневной — не пробуем 10 минут; при других сбоях — полминуты.
      cloudPausedUntil = Date.now() + (e instanceof HttpStatus && e.status === 429 ? 600000 : 30000)
      if (mine !== token) return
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
  const nativeTts = plugin('TextToSpeech')
  if (!s && nativeTts) {
    // В приложении Android нет speechSynthesis — говорим системным голосом через плагин.
    const mine = token
    void nativeTts.speak({ text, lang: lang === 'kk' ? 'kk-KZ' : 'ru-RU', rate }).catch(() => {}).finally(() => mine === token && onEnd?.())
    return
  }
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
let recording: AbortController | null = null

export type ListenError = 'unsupported' | 'denied' | 'nothing' | 'failed'
/** requireSpeech — не отправлять запись на сервер, если речи не было (режим диалога). */
export type ListenOptions = { requireSpeech?: boolean; noSpeechMs?: number }
export const browserRecognition = () => Boolean(recognitionClass())

/** Распознавание фразы. cloud — запись и распознавание через сервер (Gemini), одинаково на всех телефонах. */
export function listen(lang: Lang, onText: (t: string) => void, onError: (e: ListenError) => void, onEnd: () => void, cloud = false, opts: ListenOptions = {}) {
  const Cls = recognitionClass()
  if (cloud && (!Cls || Date.now() >= sttPausedUntil)) return listenCloud(lang, onText, onError, onEnd, Boolean(Cls), opts)
  if (!Cls) {
    onError('unsupported')
    onEnd()
    return
  }
  cancelListening()
  stopSpeaking() // микрофон не должен слышать собственный голос приложения
  beep('listen')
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

/** Запись уже есть, поэтому при коротком сбое отправляем её ещё раз, а не просим повторить. */
async function transcribeWithRetry(audio: string, lang: Lang) {
  try {
    return await transcribe(audio, lang)
  } catch (e) {
    if (!(e instanceof TypeError || (e instanceof HttpStatus && e.status >= 500))) throw e
    await new Promise((r) => setTimeout(r, 700))
    return transcribe(audio, lang)
  }
}

function listenCloud(lang: Lang, onText: (t: string) => void, onError: (e: ListenError) => void, onEnd: () => void, canFallback: boolean, opts: ListenOptions = {}) {
  cancelListening()
  stopSpeaking()
  const ctrl = new AbortController()
  recording = ctrl
  audio() // будим звук в момент касания (iPhone)
  void (async () => {
    try {
      const audio = await recordPhrase({
        // Сигнал «слушаю» — только когда микрофон уже открыт, иначе первые слова теряются.
        // Пауза нужна, чтобы сам сигнал не попал в запись.
        onReady: async () => {
          if (ctrl.signal.aborted) return
          beep('listen')
          await new Promise((r) => setTimeout(r, 280))
        },
        signal: ctrl.signal, requireSpeech: opts.requireSpeech, noSpeechMs: opts.noSpeechMs })
      if (ctrl.signal.aborted) return
      beep('heard')
      const { text } = await transcribeWithRetry(audio, lang)
      if (ctrl.signal.aborted) return
      if (text.trim()) onText(text.trim())
      else onError('nothing')
    } catch (e) {
      if (ctrl.signal.aborted) return
      const name = (e as Error)?.name
      if (name === 'NotAllowedError' || name === 'SecurityError') onError('denied')
      else if (e instanceof NoSpeech) onError('nothing')
      else if (name === 'NotFoundError') onError('unsupported')
      else {
        // Сказанное уже потеряно: просим повторить, а следующую фразу распознаёт сам браузер.
        if (canFallback) sttPausedUntil = Date.now() + 30000
        onError('failed')
      }
    } finally {
      if (recording === ctrl) {
        recording = null
        onEnd()
      }
    }
  })()
}

export function cancelListening() {
  const rec = active
  active = null
  rec?.abort()
  recording?.abort()
  recording = null
}
