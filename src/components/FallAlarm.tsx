import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../app-context.tsx'
import { sendAlert } from '../lib/api.ts'
import { parseCommand } from '../lib/commands.ts'
import { watchFalls } from '../lib/fall.ts'
import { currentPosition } from '../lib/geo.ts'
import { beep, callNumber, isNative, sendSms } from '../lib/native.ts'
import { stopSpeaking } from '../lib/speech.ts'
import { Confirm } from './ui.tsx'

const WAIT = 30

/** Следит за падениями, пока включено в настройках. 30 секунд ждёт ответа, затем зовёт доверенного человека. */
export function FallAlarm() {
  const { t, say, vibrate, settings, startListening, stopListening } = useApp()
  const [state, setState] = useState<'idle' | 'count' | 'sent'>('idle')
  const [left, setLeft] = useState(WAIT)
  const [ask112, setAsk112] = useState(false)
  const [delivered, setDelivered] = useState(false)
  const stateRef = useRef(state)
  stateRef.current = state
  const phone = settings.phone.replace(/[^\d+]/g, '')

  const cancel = useCallback(() => {
    if (stateRef.current !== 'count') return
    stopListening()
    setState('idle')
    say(t.fallCancelled)
  }, [say, stopListening, t])

  useEffect(() => {
    if (!settings.fall) return
    return watchFalls(() => {
      if (stateRef.current !== 'idle') return
      setLeft(WAIT)
      setState('count')
    })
  }, [settings.fall])

  // «Мен жақсымын» голосом из любого места приложения.
  useEffect(() => {
    window.addEventListener('kb-ok', cancel)
    return () => window.removeEventListener('kb-ok', cancel)
  }, [cancel])

  // Начало тревоги: сильная вибрация, сигнал, вопрос и ожидание ответа голосом.
  useEffect(() => {
    if (state !== 'count') return
    vibrate([800, 200, 800, 200, 800])
    beep('alarm')
    say(t.fallAsk, () => {
      if (stateRef.current !== 'count') return
      startListening((raw) => (parseCommand(raw).type === 'ok' ? cancel() : undefined), { dialog: false })
    })
  }, [state])

  const send = useCallback(async () => {
    setState('sent')
    stopListening()
    stopSpeaking()
    let where: { lat: number; lon: number } | undefined
    try {
      const pos = await currentPosition()
      where = { lat: pos.coords.latitude, lon: pos.coords.longitude }
    } catch { /* без координат тоже сообщаем */ }
    const link = where ? ` https://www.openstreetmap.org/?mlat=${where.lat}&mlon=${where.lon}#map=18/${where.lat}/${where.lon}` : ''
    let sent = false
    if (settings.tgChatId) {
      try {
        await sendAlert({ chatId: settings.tgChatId, sig: settings.tgSig, kind: 'fall', user: settings.userName, ...where })
        sent = true
      } catch { /* попробуем SMS и звонок */ }
    }
    if (phone && (await sendSms(phone, `${t.smsText}${link}`))) sent = true
    setDelivered(sent)
    say(sent ? t.fallSent : phone ? t.fallCallNow : t.fallNoContact, () => {
      // В приложении Android звонок идёт сам; в браузере человек нажимает большую кнопку.
      if (phone && isNative()) void callNumber(phone).finally(() => setAsk112(true))
      else setAsk112(true)
    })
  }, [phone, say, settings.tgChatId, settings.tgSig, settings.userName, stopListening, t])

  // Обратный отсчёт с напоминаниями каждые 10 секунд.
  useEffect(() => {
    if (state !== 'count') return
    const id = setInterval(() => {
      setLeft((n) => {
        const v = n - 1
        if (v > 0 && v % 10 === 0) { beep('alarm'); vibrate([600]); say(`${v} ${t.fallLeft} ${t.fallAsk}`) }
        if (v <= 0) { clearInterval(id); void send() }
        return Math.max(0, v)
      })
    }, 1000)
    return () => clearInterval(id)
  }, [state, send])

  if (state === 'idle') return null
  return (
    <div role="alertdialog" aria-modal="true" aria-label={t.fallTitle} className="fixed inset-0 z-[60] flex flex-col gap-3 bg-bg p-3" style={{ paddingTop: 'max(.75rem, env(safe-area-inset-top))', paddingBottom: 'max(.75rem, env(safe-area-inset-bottom))' }}>
      {state === 'count' ? (
        <button type="button" className="btn btn-warn flex-1 !flex-col !text-3xl" onClick={cancel}>
          <span>{t.fallTitle}</span>
          <span className="text-6xl font-black" aria-live="off">{left}</span>
          <span>{t.imOk}</span>
        </button>
      ) : (
        <>
          <p className="panel text-xl font-bold">{delivered ? t.fallSent : phone ? t.fallCallNow : t.fallNoContact}</p>
          {phone && <a className="btn btn-primary min-h-[22vh] !text-3xl" href={`tel:${phone}`}>{t.call}: {settings.phone}</a>}
          <a className="btn btn-warn min-h-[18vh] !text-3xl" href="tel:112">{t.call112}</a>
          {ask112 && <Confirm question={t.fallAsk112} onAnswer={(yes) => { if (yes) void callNumber('112'); else setState('idle') }} />}
          <button type="button" className="chip self-center" onClick={() => setState('idle')}>{t.close}</button>
        </>
      )}
    </div>
  )
}
