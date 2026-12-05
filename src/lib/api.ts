// Все обращения к AI и маршрутизации идут через наш backend: ключей во frontend нет.
import type { Lang } from '../i18n.ts'
import type { Command, VisionMode } from './commands.ts'
import type { Point } from './geo.ts'

export class NotConfigured extends Error {}

export class HttpStatus extends Error {
  status: number
  constructor(status: number) {
    super(`HTTP ${status}`)
    this.status = status
  }
}

async function post<T>(url: string, body: unknown, timeout = 30000): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  })
  if (res.status === 503) throw new NotConfigured()
  if (!res.ok) throw new HttpStatus(res.status)
  return res.json() as Promise<T>
}

export type Health = { ai: boolean; stt: boolean; telegram: boolean }
let healthCache: Promise<Health> | null = null
/** Что умеет сервер. Результат кэшируется, ошибка сети не кэшируется. */
export function health(): Promise<Health> {
  healthCache ??= fetch('/api/health', { signal: AbortSignal.timeout(6000) })
    .then((r) => r.json())
    .then((j) => ({ ai: Boolean(j.ai), stt: Boolean(j.stt), telegram: Boolean(j.telegram) }))
    .catch(() => {
      healthCache = null
      return { ai: false, stt: false, telegram: false }
    })
  return healthCache
}
export const aiAvailable = async () => (await health()).ai

export type Danger = 'none' | 'caution' | 'danger'
export const analyzeImage = (image: string, mode: VisionMode, lang: Lang, detail = false) =>
  post<{ text: string; danger: Danger }>('/api/vision', { image, mode, lang, detail })

export const transcribe = (audio: string, lang: Lang) => post<{ text: string }>('/api/stt', { audio, lang }, 20000)

export const understand = (text: string, lang: Lang, places: string[]) =>
  post<{ command?: Command | null; answer?: string }>('/api/intent', { text, lang, places }, 20000)

export const telegramInfo = () => post<{ bot: string }>('/api/tginfo', {}, 10000)
export const telegramLink = (code: string) => post<{ chatId: string; sig: string; name: string }>('/api/tglink', { code }, 15000)
export const sendAlert = (body: { chatId: string; sig: string; lat?: number; lon?: number; kind: 'fall' | 'test'; user?: string }) =>
  post<{ ok: boolean }>('/api/alert', body, 15000)

export const askAssistant = (question: string, lang: Lang) =>
  post<{ text: string }>('/api/assistant', { question, lang })

export type Turn = 'left' | 'right' | 'straight' | 'back' | 'arrive'
export type Step = Point & { turn: Turn }
export type Route = { distance: number; path: Point[]; steps: Step[] }

export const fetchRoute = (from: Point, to: Point) => post<Route>('/api/route', { from, to })
