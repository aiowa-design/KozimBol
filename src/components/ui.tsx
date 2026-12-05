import { useEffect, useRef } from 'react'
import { useApp } from '../app-context.tsx'
import { parseCommand } from '../lib/commands.ts'

const PATHS = {
  camera: 'M4 7h3l2-3h6l2 3h3v13H4z M12 10a4 4 0 1 0 .01 0',
  map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z M9 4v14 M15 6v14',
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z M5 11a7 7 0 0 0 14 0 M12 18v3',
  nav: 'M12 3l7 18-7-4-7 4z',
  home: 'M3 11l9-8 9 8 M5 10v11h14V10',
  user: 'M12 4a4 4 0 1 0 .01 0 M4 21c1-5 4-7 8-7s7 2 8 7',
  gear: 'M4 7h16 M4 12h16 M4 17h16 M9 5v4 M15 10v4 M8 15v4',
  back: 'M15 5l-7 7 7 7',
  chat: 'M4 5h16v11H9l-5 4z M8 9h8 M8 12h5',
  chev: 'M9 6l6 6-6 6',
  stop: 'M7 7h10v10H7z',
}

export function Icon({ name, size = '1.6rem' }: { name: keyof typeof PATHS; size?: string }) {
  return (
    <svg aria-hidden="true" focusable="false" width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  )
}

export function Title({ children }: { children: string }) {
  const ref = useRef<HTMLHeadingElement>(null)
  // Фокус на заголовок, чтобы экранный диктор сообщил о смене экрана.
  useEffect(() => ref.current?.focus(), [])
  return <h1 ref={ref} tabIndex={-1} className="text-xl font-extrabold focus:outline-none">{children}</h1>
}

export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const { t } = useApp()
  return (
    <button type="button" role="switch" aria-checked={value} className="row" onClick={() => onChange(!value)}>
      <span className="min-w-0 flex-1 text-left">{label}</span>
      <span aria-hidden="true" className={`switch ${value ? 'switch-on' : ''}`}><span /></span>
      <span className="sr-only">: {value ? t.on : t.off}</span>
    </button>
  )
}

/** Голосовое подтверждение: вопрос звучит вслух, ответить можно голосом или кнопкой. */
export function Confirm({ question, onAnswer }: { question: string; onAnswer: (yes: boolean) => void }) {
  const { t, say, confirmRef, startListening, stopListening, server } = useApp()
  const cloud = useRef(false)
  cloud.current = Boolean(server?.stt)
  const answer = useRef(onAnswer)
  answer.current = onAnswer
  useEffect(() => {
    let alive = true
    const done = (yes: boolean) => {
      if (!alive) return
      alive = false
      confirmRef.current = null
      stopListening()
      answer.current(yes)
    }
    confirmRef.current = done
    say(question, () => {
      const speechInput = 'SpeechRecognition' in window || 'webkitSpeechRecognition' in window || cloud.current
      if (alive && speechInput) {
        startListening((raw) => {
          const c = parseCommand(raw).type
          if (c === 'yes' || c === 'no') done(c === 'yes')
          else say(question)
        })
      }
    })
    return () => {
      alive = false
      confirmRef.current = null
    }
  }, [question])
  return (
    <div role="alertdialog" aria-label={question} className="panel border-2 border-teal">
      <p className="mb-3 text-lg font-bold">{question}</p>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className="btn btn-primary" onClick={() => confirmRef.current?.(true)}>{t.yes}</button>
        <button type="button" className="btn" onClick={() => confirmRef.current?.(false)}>{t.no}</button>
      </div>
    </div>
  )
}
