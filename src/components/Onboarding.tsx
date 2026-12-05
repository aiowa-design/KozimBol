import { useEffect, useRef, useState } from 'react'
import { useApp } from '../app-context.tsx'
import { parseModeAnswer } from '../lib/commands.ts'
import { beep } from '../lib/native.ts'
import { browserRecognition, cancelListening, listen, stopSpeaking } from '../lib/speech.ts'

type Step = 'tap' | 'ask' | 1 | 2 | 'heard' | 'missed' | 'gaveUp' | 3 | 4 | 5

/** Первый запуск: одно касание (браузер не даёт говорить раньше), вопрос о режиме и пошаговое обучение. */
export function Onboarding() {
  const { t, say, update, settings, server, go } = useApp()
  const [step, setStep] = useState<Step>('tap')
  const decided = useRef(false)
  const timer = useRef<number | undefined>(undefined)

  const cloud = () => Boolean(server?.stt) && (settings.smartVoice || !browserRecognition())
  const hear = (onText: (s: string) => void, onNothing: () => void) =>
    listen(settings.lang, onText, (e) => (e === 'nothing' || e === 'failed' ? onNothing() : undefined), () => {}, cloud())

  useEffect(() => () => { clearTimeout(timer.current); cancelListening() }, [])

  const chooseMode = (mode: 'voice' | 'screen') => {
    if (decided.current) return
    decided.current = true
    clearTimeout(timer.current)
    cancelListening()
    update({ simple: mode === 'voice' })
    beep('ready')
    setStep(1)
    say(`${mode === 'voice' ? t.modeVoiceOn : t.modeScreenOn} ${t.tut1}`)
  }

  const ask = () => {
    setStep('ask')
    say(t.askMode, () => {
      // Молчание 10 секунд — включаем голосовой режим: так человек точно услышит подсказки.
      timer.current = window.setTimeout(() => chooseMode('voice'), 10000)
      hear((text) => chooseMode(parseModeAnswer(text) ?? 'voice'), () => chooseMode('voice'))
    })
  }

  const finish = () => {
    clearTimeout(timer.current)
    cancelListening()
    stopSpeaking()
    update({ onboarded: true })
    go('home')
    say(t.ready)
  }

  const next = () => {
    switch (step) {
      case 'tap': return ask()
      case 'ask': return // во время вопроса касание выбирает зону (см. кнопки ниже)
      case 1:
        setStep(2)
        return say(settings.simple ? t.tut2voice : t.tut2screen)
      case 2:
      case 'missed':
        // Пробуем микрофон: любое услышанное слово — успех. Если не услышали — даём ещё одну попытку.
        return hear(
          () => { setStep('heard'); say(t.heardYou) },
          () => {
            if (step === 'missed') { setStep('gaveUp'); say(t.micRetryFailed) }
            else { setStep('missed'); say(t.micRetry) }
          },
        )
      case 'heard':
      case 'gaveUp':
        setStep(3)
        return say(t.tut3)
      case 3:
        setStep(4)
        return say(t.tut4)
      case 4:
        setStep(5)
        return say(t.tut5)
      case 5:
        return finish()
    }
  }

  const text: Record<Step, string> = {
    tap: t.tapAnywhere, ask: t.askMode, 1: t.tut1, 2: settings.simple ? t.tut2voice : t.tut2screen,
    heard: t.heardYou, missed: t.micRetry, gaveUp: t.micRetryFailed, 3: t.tut3, 4: t.tut4, 5: t.tut5,
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="KozimBol" className="fixed inset-0 z-50 flex flex-col bg-bg" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      {step !== 'tap' && step !== 'ask' && (
        <button type="button" className="chip absolute right-3 z-10" style={{ top: 'calc(env(safe-area-inset-top) + .75rem)' }} onClick={finish}>{t.tutSkip}</button>
      )}
      {step === 'ask' ? (
        <div className="flex flex-1 flex-col gap-3 p-3">
          <p className="panel text-lg font-bold">{t.askMode}</p>
          <button type="button" className="btn btn-primary flex-1 !text-2xl" onClick={() => chooseMode('voice')}>{t.modeVoice}</button>
          <button type="button" className="btn flex-1 !border-4 !text-2xl" onClick={() => chooseMode('screen')}>{t.modeScreen}</button>
        </div>
      ) : (
        <button type="button" className="flex flex-1 flex-col items-center justify-center gap-6 p-8 text-center" onClick={next}>
          <img src="/logo.png" alt="" className="logo w-56 max-w-[70%]" />
          <span className="text-2xl font-extrabold leading-snug">{text[step]}</span>
          {step !== 'tap' && <span className="note">{t.tapAnywhere}</span>}
        </button>
      )}
    </div>
  )
}
