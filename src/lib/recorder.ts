// Запись одной фразы с микрофона в WAV 16 кГц. Запись останавливается сама после паузы в речи.
// WAV понимают все модели и браузеры, в отличие от webm/mp4, которые пишет MediaRecorder.
import { audio } from './native.ts'
import { createVad } from './vad.ts'

export type RecordOptions = { maxMs?: number; silenceMs?: number; noSpeechMs?: number; signal?: AbortSignal; requireSpeech?: boolean
  /** Микрофон открыт: можно подать сигнал «говорите». Запись начнётся после него. */
  onReady?: () => Promise<void> | void }

export class NoSpeech extends Error {}

type SessionType = 'playback' | 'play-and-record' | 'auto'
/** iPhone (Safari 16.4+): после микрофона звук остаётся в «режиме звонка» и уходит в тихий
 *  разговорный динамик, а не на громкий динамик, HDMI или AirPlay. Явно переключаем режим. */
let recording = 0
export function setAudioSession(type: SessionType) {
  if (type === 'playback' && recording > 0) return // идёт запись — не отбираем микрофон
  try {
    const s = (navigator as unknown as { audioSession?: { type: SessionType } }).audioSession
    if (s && s.type !== type) s.type = type
  } catch {}
}

export async function recordPhrase({ maxMs = 15000, silenceMs = 1400, noSpeechMs = 6000, signal, requireSpeech = false, onReady }: RecordOptions = {}): Promise<string> {
  // Контекст берём до первого await: на iPhone он должен быть создан в момент касания.
  const ctx = audio()
  if (!ctx) throw new Error('no audio')
  setAudioSession('play-and-record')
  recording++
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } })
  } catch (e) {
    recording--
    setAudioSession('playback')
    throw e
  }
  if (ctx.state !== 'running') await ctx.resume().catch(() => {})
  try {
    await onReady?.()
    if (signal?.aborted) throw new DOMException('aborted', 'AbortError')
    const source = ctx.createMediaStreamSource(stream)
    const node = ctx.createScriptProcessor(4096, 1, 1)
    const chunks: Float32Array[] = []
    const started = performance.now()
    const vad = createVad()
    let quiet = false
    await new Promise<void>((resolve, reject) => {
      const finish = () => resolve()
      signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
      node.onaudioprocess = (e) => {
        const data = new Float32Array(e.inputBuffer.getChannelData(0))
        chunks.push(data)
        let sum = 0
        for (const v of data) sum += v * v
        const rms = Math.sqrt(sum / data.length)
        const now = performance.now()
        vad.push(rms, now)
        if (now - started > maxMs) finish()
        else if (vad.spoke && now - vad.lastVoice > silenceMs) finish()
        // Тишину не считаем ошибкой: отправляем запись, а модель сама скажет, была ли речь.
        // В режиме диалога тишину на сервер не отправляем — это лишние запросы.
        else if (!vad.spoke && now - started > noSpeechMs && now - vad.lastVoice > silenceMs) {
          quiet = requireSpeech
          finish()
        }
      }
      source.connect(node)
      node.connect(ctx.destination)
    })
    node.onaudioprocess = null
    node.disconnect()
    source.disconnect()
    if (quiet || !chunks.length) throw new NoSpeech()
    return toWavDataUrl(chunks, ctx.sampleRate)
  } finally {
    stream.getTracks().forEach((x) => x.stop())
    recording--
    // Микрофон выключен — возвращаем обычное воспроизведение через громкий динамик / экран.
    setAudioSession('playback')
  }
}

export function toWavDataUrl(chunks: Float32Array[], rate: number, target = 16000): string {
  const total = chunks.reduce((n, c) => n + c.length, 0)
  const ratio = rate / target
  const length = Math.floor(total / ratio)
  const pcm = new Int16Array(length)
  // Простое понижение частоты с усреднением.
  const all = new Float32Array(total)
  let off = 0
  for (const c of chunks) { all.set(c, off); off += c.length }
  for (let i = 0; i < length; i++) {
    const from = Math.floor(i * ratio)
    const to = Math.min(total, Math.floor((i + 1) * ratio))
    let s = 0
    for (let j = from; j < to; j++) s += all[j]
    const v = Math.max(-1, Math.min(1, s / Math.max(1, to - from)))
    pcm[i] = v < 0 ? v * 0x8000 : v * 0x7fff
  }
  const buf = new ArrayBuffer(44 + pcm.byteLength)
  const dv = new DataView(buf)
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)) }
  str(0, 'RIFF'); dv.setUint32(4, 36 + pcm.byteLength, true); str(8, 'WAVEfmt ')
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true)
  dv.setUint32(24, target, true); dv.setUint32(28, target * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true)
  str(36, 'data'); dv.setUint32(40, pcm.byteLength, true)
  new Int16Array(buf, 44).set(pcm)
  const bytes = new Uint8Array(buf)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return `data:audio/wav;base64,${btoa(bin)}`
}
