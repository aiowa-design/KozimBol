import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../app-context.tsx'
import { Confirm, Icon, Title, Toggle } from '../components/ui.tsx'
import { aiAvailable, analyzeImage, NotConfigured } from '../lib/api.ts'
import type { VisionMode } from '../lib/commands.ts'

export function Camera() {
  const { t, lang, say, vibrate, intent, setIntent } = useApp()
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const alive = useRef(true)
  const busyRef = useRef(false)
  const [state, setState] = useState<'off' | 'ask' | 'on'>('off')
  const [ai, setAi] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState('')
  const [auto, setAuto] = useState(false)
  const pending = useRef<VisionMode | null>(null)

  const report = useCallback((text: string) => { setResult(text); say(text) }, [say])

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((x) => x.stop())
    stream.current = null
    setState('off')
    setAuto(false)
  }, [])

  useEffect(() => {
    alive.current = true
    void aiAvailable().then((v) => alive.current && setAi(v))
    const halt = () => setAuto(false)
    // В фоне камера выключается, чтобы кадры не отправлялись незаметно.
    const hidden = () => document.hidden && stop()
    window.addEventListener('kb-stop', halt)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      alive.current = false
      window.removeEventListener('kb-stop', halt)
      document.removeEventListener('visibilitychange', hidden)
      stream.current?.getTracks().forEach((x) => x.stop())
    }
  }, [stop])

  const start = async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      if (!alive.current) return s.getTracks().forEach((x) => x.stop())
      stream.current = s
      video.current!.srcObject = s
      await video.current!.play()
      setState('on')
      vibrate(120)
      if (!pending.current) say(t.cameraOn)
    } catch {
      setState('off')
      report(t.cameraError)
    }
  }

  const analyze = useCallback(async (mode: VisionMode, silentStart = false) => {
    if (busyRef.current) return
    const v = video.current
    if (!stream.current || !v?.videoWidth) return report(t.needCamera)
    busyRef.current = true
    setBusy(true)
    if (!silentStart) say(t.analyzing)
    try {
      const scale = Math.min(1, 1024 / Math.max(v.videoWidth, v.videoHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(v.videoWidth * scale)
      canvas.height = Math.round(v.videoHeight * scale)
      canvas.getContext('2d')!.drawImage(v, 0, 0, canvas.width, canvas.height)
      const { text } = await analyzeImage(canvas.toDataURL('image/jpeg', 0.75), mode, lang)
      if (alive.current && stream.current) report(text)
    } catch (e) {
      if (!alive.current) return
      setAuto(false)
      if (e instanceof NotConfigured) { setAi(false); report(t.aiOff) }
      else report(navigator.onLine ? t.aiError : t.offline)
    } finally {
      busyRef.current = false
      if (alive.current) setBusy(false)
    }
  }, [lang, report, say, t])

  // Команда голосом: сначала камера с подтверждением, затем анализ.
  useEffect(() => {
    if (intent?.type !== 'vision') return
    pending.current = intent.mode
    setIntent(null)
    if (!stream.current) setState('ask')
  }, [intent, setIntent])

  useEffect(() => {
    if (!pending.current || state !== 'on') return
    const mode = pending.current
    pending.current = null
    void analyze(mode)
  }, [state, intent, analyze])

  useEffect(() => {
    if (!auto) return
    void analyze('obstacles', true)
    const id = setInterval(() => void analyze('obstacles', true), 8000)
    return () => clearInterval(id)
  }, [auto, analyze])

  const more: [VisionMode, string][] = [
    ['describe', t.describe], ['obstacles', t.obstacles], ['text', t.readText], ['left', t.left], ['right', t.right],
  ]

  return (
    <>
      <Title>{t.cameraAI}</Title>
      {ai === false && <p className="warning">{t.aiOff}</p>}
      {state === 'ask' && (
        <Confirm question={t.askCamera} onAnswer={(yes) => {
          if (yes) void start()
          else { pending.current = null; setState('off'); say(t.cameraOff) }
        }} />
      )}
      <video ref={video} playsInline muted aria-label={t.camera}
        className={state === 'on' ? 'max-h-[40vh] w-full rounded-2xl bg-black object-cover' : 'hidden'} />
      {(busy || result) && <p role="status" className="panel text-lg font-bold">{busy && !auto ? t.analyzing : result}</p>}
      {state === 'off' && (
        <button type="button" className="btn btn-primary min-h-28 !flex-col !text-xl" onClick={() => setState('ask')}>
          <Icon name="camera" size="2.4rem" />{t.cameraStart}
        </button>
      )}
      {state === 'on' && (
        <>
          <button type="button" disabled={busy} className="btn btn-primary min-h-16 !text-lg" onClick={() => void analyze('front')}>{t.front}</button>
          <div role="group" aria-label={t.moreActions} className="flex flex-wrap gap-2">
            {more.map(([mode, label]) => (
              <button key={mode} type="button" disabled={busy} className="chip" onClick={() => void analyze(mode)}>{label}</button>
            ))}
          </div>
          {ai && <div className="group"><Toggle label={t.autoMode} value={auto} onChange={(v) => { setAuto(v); say(v ? t.autoOn : t.autoOff) }} /></div>}
          <button type="button" className="chip self-start !border-warn" onClick={() => { stop(); say(t.cameraOff) }}>
            <Icon name="stop" size="1.1rem" />{t.cameraStop}
          </button>
        </>
      )}
      {ai === false && <button type="button" className="chip self-start" onClick={() => report(t.demoSample)}>{t.demoButton}</button>}
      <p className="note">{t.aiNote}</p>
    </>
  )
}
