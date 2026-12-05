import { useApp } from '../app-context.tsx'
import { Icon, Title } from '../components/ui.tsx'

export function Home() {
  const { t, go, say, settings, listening, startListening, stopListening, setIntent } = useApp()
  if (settings.simple) {
    return (
      <>
        <Title>{t.slogan}</Title>
        <button type="button" aria-pressed={listening} className="btn btn-primary min-h-[38vh] !flex-col !text-3xl"
          onClick={() => (listening ? stopListening() : startListening())}>
          <Icon name="mic" size="4rem" />{listening ? t.listening : t.speak}
        </button>
        <button type="button" className="btn min-h-[38vh] !flex-col !border-4 !text-3xl"
          onClick={() => { setIntent({ type: 'vision', mode: 'front' }); go('camera') }}>
          <Icon name="camera" size="4rem" />{t.front}
        </button>
        <button type="button" className="chip self-start" onClick={() => say(`${t.modeVoiceHint} ${t.help}`)}>{t.howTo}</button>
      </>
    )
  }
  const tiles = [
    { page: 'camera', icon: 'camera', label: t.cameraAI, desc: t.cameraDesc, tint: 'bg-tint1' },
    { page: 'map', icon: 'map', label: t.map, desc: t.mapDesc, tint: 'bg-tint2' },
    { page: 'assistant', icon: 'mic', label: t.voiceAssistant, desc: t.assistantDesc, tint: 'bg-tint3' },
    { page: 'navigation', icon: 'nav', label: t.navigation, desc: t.navDesc, tint: 'bg-tint1' },
  ] as const
  return (
    <>
      <Title>{t.slogan}</Title>
      <div className="grid grid-cols-2 gap-3">
        {tiles.map((x) => (
          <button key={x.page} type="button" className="tile" onClick={() => { say(x.label); go(x.page) }}>
            <span className={`grid h-11 w-11 place-items-center rounded-xl text-on-tint ${x.tint}`}><Icon name={x.icon} size="1.5rem" /></span>
            <span className="min-w-0 break-words hyphens-auto">
              <span className="block text-lg font-extrabold leading-tight">{x.label}</span>
              <span className="block text-sm">{x.desc}</span>
            </span>
          </button>
        ))}
      </div>
      <button type="button" className="chip self-start" onClick={() => say(`${t.welcome} ${t.safety}`)}>{t.howTo}</button>
      <p className="note">{t.safety}</p>
    </>
  )
}
