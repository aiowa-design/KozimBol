// Определение речи по громкости. Чистая логика без браузера, покрыта тестами.
export type Vad = { push(rms: number, now: number): boolean; readonly spoke: boolean; readonly lastVoice: number }

/** Шум оцениваем всё время записи: вниз — сразу, вверх — медленно. Поэтому речь с первой же
 *  секунды не принимается за шум, а в шумном месте порог постепенно поднимается. */
export function createVad(): Vad {
  let noise = 0
  let voiced = 0
  let spoke = false
  let lastVoice = 0
  return {
    push(rms, now) {
      noise = Math.max(0.002, noise ? Math.min(rms, noise * 1.04) : Math.min(rms, 0.01))
      const voice = rms > Math.max(0.006, noise * 2.5)
      if (voice) {
        lastVoice = now
        // Один громкий блок — щелчок или стук, а не речь.
        if (++voiced >= 2) spoke = true
      }
      return voice
    },
    get spoke() { return spoke },
    get lastVoice() { return lastVoice },
  }
}
