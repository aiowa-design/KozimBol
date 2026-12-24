// Кэшируется только оболочка приложения. Ответы AI, маршруты и тайлы карты не кэшируются,
// чтобы пользователь не услышал устаревшие сведения.
const CACHE = 'kozimbol-v10'

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE)
      const page = await fetch('/', { cache: 'reload' })
      const html = await page.clone().text()
      await cache.put('/', page)
      const assets = [...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1])
      await cache.addAll([...new Set([...assets, '/icon-512.png', '/logo.png'])])
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Кэш озвученных фраз (kozimbol-tts-*) не трогаем: он нужен между обновлениями.
      for (const key of await caches.keys()) if (key !== CACHE && !key.startsWith('kozimbol-tts')) await caches.delete(key)
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return
  // Сначала сеть, при её отсутствии — кэш.
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE)
      try {
        const fresh = await fetch(event.request)
        if (fresh.ok) await cache.put(event.request, fresh.clone())
        return fresh
      } catch {
        return (
          (await cache.match(event.request, { ignoreVary: true })) ??
          (event.request.mode === 'navigate' ? await cache.match('/') : undefined) ??
          Response.error()
        )
      }
    })(),
  )
})
