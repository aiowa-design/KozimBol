// Все обращения к AI и маршрутизации идут через наш backend: ключей во frontend нет.
import type { Lang } from '../i18n.ts'
import type { VisionMode } from './commands.ts'
import type { Point } from './geo.ts'

export class NotConfigured extends Error {}

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  })
  if (res.status === 503) throw new NotConfigured()
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json() as Promise<T>
}

export async function aiAvailable(): Promise<boolean> {
  try {
    const res = await fetch('/api/health', { signal: AbortSignal.timeout(5000) })
    return Boolean((await res.json()).ai)
  } catch {
    return false
  }
}

export const analyzeImage = (image: string, mode: VisionMode, lang: Lang) =>
  post<{ text: string }>('/api/vision', { image, mode, lang })

export const askAssistant = (question: string, lang: Lang) =>
  post<{ text: string }>('/api/assistant', { question, lang })

export type Turn = 'left' | 'right' | 'straight' | 'back' | 'arrive'
export type Step = Point & { turn: Turn }
export type Route = { distance: number; path: Point[]; steps: Step[] }

export const fetchRoute = (from: Point, to: Point) => post<Route>('/api/route', { from, to })
