// Обнаружение падения по акселерометру: невесомость или сильный удар, затем телефон лежит неподвижно.
// Порог подобран консервативно; ложные срабатывания отменяются ответом «Мен жақсымын».

export type FallOptions = { impact?: number; freefall?: number; stillMs?: number }

export function createFallDetector(onFall: () => void, { impact = 25, freefall = 3, stillMs = 2500 }: FallOptions = {}) {
  let freefallAt = -Infinity
  let impactAt: number | null = null
  let samples: number[] = []
  return (g: number, now: number) => {
    if (g < freefall) freefallAt = now
    // Удар после короткого падения или очень сильный удар сам по себе.
    if ((g > impact && now - freefallAt < 1000) || g > impact * 1.5) {
      impactAt = now
      samples = []
      return
    }
    if (impactAt === null || now - impactAt < 500) return
    samples.push(g)
    if (samples.length > 60) samples.shift()
    if (now - impactAt < stillMs) return
    const mean = samples.reduce((a, b) => a + b, 0) / samples.length
    const sd = Math.sqrt(samples.reduce((a, b) => a + (b - mean) ** 2, 0) / samples.length)
    if (sd < 0.8 && Math.abs(mean - 9.8) < 2) {
      impactAt = null
      onFall()
    } else if (now - impactAt > stillMs * 2.5) impactAt = null // человек двигается — значит, всё в порядке
  }
}

export function watchFalls(onFall: () => void): () => void {
  const detect = createFallDetector(onFall)
  const handler = (e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity
    if (!a || a.x == null) return
    detect(Math.hypot(a.x, a.y ?? 0, a.z ?? 0), performance.now())
  }
  window.addEventListener('devicemotion', handler)
  return () => window.removeEventListener('devicemotion', handler)
}

/** iPhone спрашивает разрешение на датчик движения; вызывать только по нажатию. */
export async function requestMotionPermission(): Promise<boolean> {
  const D = (window as unknown as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } }).DeviceMotionEvent
  if (typeof D?.requestPermission === 'function') {
    try { return (await D.requestPermission()) === 'granted' } catch { return false }
  }
  return 'DeviceMotionEvent' in window
}
