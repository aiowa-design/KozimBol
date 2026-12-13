// Слияние данных телефона и аккаунта. Чистые функции, покрыты тестами.
import type { PlaceKind } from './commands.ts'

/** Настройки, которые переносятся между телефонами. «Падение» не переносим: оно требует разрешения датчика на каждом телефоне. */
export const SYNCED = ['lang', 'voice', 'kkVoice', 'rate', 'size', 'theme', 'simple', 'vibration', 'phone', 'smartVoice', 'dialog',
  'onboarded', 'lastMode', 'userName', 'tgChatId', 'tgSig', 'tgName'] as const

type Place = { id: string; kind: PlaceKind; name: string; lat: number; lon: number }

export function pickSynced(settings: Record<string, unknown>) {
  return Object.fromEntries(SYNCED.filter((k) => k in settings).map((k) => [k, settings[k]]))
}

/** Настройки из аккаунта главнее; места объединяются (дом/работа/поликлиника — из аккаунта, свои — по названию). */
export function mergeCloud<S extends Record<string, unknown>>(local: S, localPlaces: Place[], cloud: { settings?: Record<string, unknown>; places?: unknown[] } | null) {
  if (!cloud) return { settings: local, places: localPlaces }
  const settings = { ...local, ...pickSynced(cloud.settings ?? {}) } as S
  const valid = (p: unknown): p is Place => {
    const x = p as Place
    return Boolean(x) && typeof x.id === 'string' && typeof x.name === 'string' && Number.isFinite(x.lat) && Number.isFinite(x.lon)
      && ['home', 'work', 'clinic', 'custom'].includes(x.kind)
  }
  const cloudPlaces = (cloud.places ?? []).filter(valid)
  const key = (p: Place) => (p.kind === 'custom' ? `custom:${p.name.toLowerCase()}` : p.kind)
  const seen = new Set(cloudPlaces.map(key))
  return { settings, places: [...cloudPlaces, ...localPlaces.filter((p) => !seen.has(key(p)))] }
}
