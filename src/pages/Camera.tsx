import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../app-context.tsx'
import { Confirm, Icon, Title, Toggle } from '../components/ui.tsx'
import { analyzeImage, NotConfigured, type Danger } from '../lib/api.ts'
import type { VisionMode } from '../lib/commands.ts'
import { beep, canVibrate, DANGER_PATTERN } from '../lib/native.ts'
import type { T } from '../i18n.ts'

export const modeLabel = (t: T, m: VisionMode) => (m === 'text' ? t.readText : t[m])
const ALL_MODES: VisionMode[] = ['front', 'describe', 'obstacles', 'text', 'left', 'right', 'money', 'color', 'light', 'bus']

class Slow extends Error {}

export function Camera() {
  const { t, lang, say, vibrate, intent, setIntent, server, settings, update } = useApp()
  const voiceMode = settings.simple
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const alive = useRef(true)
  const busyRef = useRef(false)
  const [state, setState] = useState<'off' | 'ask' | 'on'>('off')
  const [aiOff, setAiOff] = useState(false)
  const ai = aiOff ? false : (server?.ai ?? null)
  const lastAlert = useRef<{ level: Danger; at: number }>({ level: 'none', at: 0 })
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

  /** Сигнал об опасности: вибрация по уровню; где вибрации нет (iPhone в браузере) — звук. */
  const signal = useCallback((level: Danger, isAuto: boolean) => {
    const now = Date.now()
    if (isAuto) {
      // В авто-режиме не повторяем одно и то же предупреждение чаще раза в 20 секунд.
      const prev = lastAlert.current
      if (level === 'none') { lastAlert.current = { level, at: now }; return }
      const rank = { none: 0, caution: 1, danger: 2 }
      if (rank[level] <= rank[prev.level] && now - prev.at < 20000) return
    }
    lastAlert.current = { level, at: now }
    vibrate([...DANGER_PATTERN[level]])
    if (level !== 'none') beep(level)
    else if (!canVibrate()) beep('ready')
  }, [vibrate])

  const analyze = useCallback(async (mode: VisionMode, opts: { silent?: boolean; detail?: boolean } = {}) => {
    if (busyRef.current) return
    const v = video.current
    if (!stream.current || !v?.videoWidth) return report(t.needCamera)
    busyRef.current = true
    setBusy(true)
    const isAuto = Boolean(opts.silent)
    if (!isAuto) {
      beep('analyzing')
      vibrate(40)
      say(t.analyzing)
      if (mode !== 'obstacles' || !auto) update({ lastMode: mode })
    }
    const slow = !isAuto ? setTimeout(() => alive.current && say(t.slowAnswer), 9000) : undefined
    try {
      // Меньший кадр — быстрее ответ на мобильном интернете; для чтения текста оставляем чёткость.
      const max = mode === 'text' ? 1024 : 768
      const scale = Math.min(1, max / Math.max(v.videoWidth, v.videoHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(v.videoWidth * scale)
      canvas.height = Math.round(v.videoHeight * scale)
      canvas.getContext('2d')!.drawImage(v, 0, 0, canvas.width, canvas.height)
      const image = canvas.toDataURL('image/jpeg', mode === 'text' ? 0.75 : 0.7)
      const res = await Promise.race([
        analyzeImage(image, mode, lang, opts.detail),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Slow()), 16000)),
      ])
      if (!alive.current || !stream.current) return
      signal(res.danger, isAuto)
      if (isAuto && res.danger === 'none') { setResult(res.text); return }
      report(res.text)
    } catch (e) {
      if (!alive.current) return
      setAuto(false)
      if (e instanceof NotConfigured) { setAiOff(true); report(t.aiOff) }
      else report(e instanceof Slow ? t.noConnection : navigator.onLine ? t.aiError : t.offline)
    } finally {
      clearTimeout(slow)
      busyRef.current = false
      if (alive.current) setBusy(false)
    }
  }, [lang, report, say, t, signal, vibrate, update, auto])

  // Команда голосом: сначала камера с подтверждением, затем анализ.
  const pendingDetail = useRef(false)
  useEffect(() => {
    if (intent?.type !== 'vision') return
    pending.current = intent.mode
    pendingDetail.current = Boolean(intent.detail)
    setIntent(null)
    if (!stream.current) setState('ask')
  }, [intent, setIntent])

  useEffect(() => {
    if (!pending.current || state !== 'on') return
    const mode = pending.current
    pending.current = null
    void analyze(mode, { detail: pendingDetail.current })
  }, [state, intent, analyze])

  const analyzeRef = useRef(analyze)
  analyzeRef.current = analyze
  useEffect(() => {
    if (!auto) return
    void analyzeRef.current('obstacles', { silent: true })
    const id = setInterval(() => void analyzeRef.current('obstacles', { silent: true }), 8000)
    return () => clearInterval(id)
  }, [auto])

  const primary = settings.lastMode
  const more = ALL_MODES.filter((m) => m !== primary)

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
        <button type="button" className={`btn btn-primary !flex-col !text-xl ${voiceMode ? 'min-h-[40vh] !text-3xl' : 'min-h-28'}`} onClick={() => setState('ask')}>
          <Icon name="camera" size="2.4rem" />{t.cameraStart}
        </button>
      )}
      {state === 'on' && voiceMode && (
        <button type="button" disabled={busy} className="btn btn-primary min-h-[28vh] !flex-col !text-2xl" onClick={() => void analyze(primary)}>
          <Icon name="camera" size="3rem" />{t.cameraAgain}: {modeLabel(t, primary)}
        </button>
      )}
      {state === 'on' && (
        <>
          {!voiceMode && <>
            <button type="button" disabled={busy} className="btn btn-primary min-h-16 !text-lg" onClick={() => void analyze(primary)}>{modeLabel(t, primary)}</button>
            <div role="group" aria-label={t.moreActions} className="flex flex-wrap gap-2">
              {more.map((mode) => (
                <button key={mode} type="button" disabled={busy} className="chip" onClick={() => void analyze(mode)}>{modeLabel(t, mode)}</button>
              ))}
            </div>
          </>}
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
