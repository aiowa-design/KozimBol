import { test } from 'node:test'
import assert from 'node:assert/strict'

test('плагин через мост Capacitor без @capacitor/core', async () => {
  const calls: unknown[] = []
  ;(globalThis as Record<string, unknown>).window = {
    Capacitor: {
      nativePromise: async (p: string, m: string, o: unknown) => { calls.push([p, m, o]); return {} },
      PluginHeaders: [{ name: 'Haptics', methods: [{ name: 'vibrate' }] }],
    },
    addEventListener() {},
  }
  const { isNative, plugin } = await import('../src/lib/native.ts')
  assert.equal(isNative(), true)
  await plugin('Haptics')!.vibrate({ duration: 50 })
  assert.deepEqual(calls, [['Haptics', 'vibrate', { duration: 50 }]])
  assert.equal(plugin('Emergency'), undefined)
})
