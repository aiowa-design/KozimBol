import { useState } from 'react'
import { useApp } from '../app-context.tsx'
import { Icon, Title } from '../components/ui.tsx'

export function Assistant() {
  const { t, say, handleText, listening, startListening, stopListening } = useApp()
  const [log, setLog] = useState<{ id: number; who: 'you' | 'bot'; text: string }[]>([])
  const [draft, setDraft] = useState('')

  const add = (who: 'you' | 'bot', text: string) => setLog((l) => [...l.slice(-9), { id: Math.random(), who, text }])
  const ask = (raw: string) => {
    add('you', raw)
    void handleText(raw, (answer) => { add('bot', answer); say(answer) })
  }
  const examples = [t.front, t.right, t.readText, t.findPharmacy]

  return (
    <>
      <Title>{t.voiceAssistant}</Title>
      <button type="button" className="btn btn-primary min-h-32 !flex-col !text-xl" aria-pressed={listening}
        onClick={() => (listening ? stopListening() : startListening(ask))}>
        <Icon name="mic" size="2.6rem" />
        {listening ? t.listening : t.speak}
      </button>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) { ask(draft.trim()); setDraft('') } }}>
        <input aria-label={t.typeQuestion} placeholder={t.typeQuestion} value={draft} onChange={(e) => setDraft(e.target.value)}
          className="min-w-0 flex-1 field" />
        <button type="submit" className="chip">{t.send}</button>
      </form>
      <div role="group" aria-label={t.moreActions} className="flex flex-wrap gap-2">
        {examples.map((x) => <button key={x} type="button" className="chip" onClick={() => ask(x)}>{x}</button>)}
        <button type="button" className="chip" onClick={() => { add('bot', t.help); say(t.help) }}>{t.howTo}</button>
      </div>
      <div role="log" aria-live="off" className="grid gap-2">
        {log.map((m) => (
          <p key={m.id} className={m.who === 'you' ? 'ml-8 rounded-2xl border-2 border-teal/30 p-3' : 'panel'}>
            <strong>{m.who === 'you' ? t.you : 'KozimBol'}: </strong>{m.text}
          </p>
        ))}
      </div>
    </>
  )
}
