import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mergeCloud, pickSynced } from '../src/lib/sync.ts'

const home = (name: string, lat: number) => ({ id: name, kind: 'home' as const, name, lat, lon: 76 })

test('без данных в аккаунте остаётся то, что на телефоне', () => {
  const r = mergeCloud({ theme: 'dark' }, [home('Үй', 43)], null)
  assert.deepEqual(r, { settings: { theme: 'dark' }, places: [home('Үй', 43)] })
})
test('настройки из аккаунта главнее, кроме несинхронизируемых', () => {
  const r = mergeCloud({ theme: 'light', fall: true, rate: 1 }, [], { settings: { theme: 'yellow', fall: false, evil: 1 } })
  assert.deepEqual(r.settings, { theme: 'yellow', fall: true, rate: 1 })
})
test('места объединяются без дублей', () => {
  const local = [home('Үй', 1), { id: 'c', kind: 'custom' as const, name: 'Спортзал', lat: 1, lon: 1 }, { id: 'w', kind: 'work' as const, name: 'Жұмыс', lat: 2, lon: 2 }]
  const cloud = [home('Үй', 9), { id: 'x', kind: 'custom' as const, name: 'спортзал', lat: 3, lon: 3 }, { bad: true }]
  const r = mergeCloud({}, local, { places: cloud })
  assert.equal(r.places.length, 3)
  assert.equal(r.places.find((p) => p.kind === 'home')!.lat, 9)
  assert.ok(r.places.some((p) => p.kind === 'work'))
})
test('в аккаунт уходят только переносимые настройки', () => {
  assert.deepEqual(pickSynced({ theme: 'dark', fall: true, rate: 1.2 }), { theme: 'dark', rate: 1.2 })
})
