import { useApp } from '../app-context.tsx'
import { Icon, Title } from '../components/ui.tsx'

export function Home() {
  const { t, go, say } = useApp()
  const tint = ['bg-sky', 'bg-mint', 'bg-lilac', 'bg-sky']
  const tiles = [
    { page: 'camera', icon: 'camera', label: t.cameraAI, desc: t.cameraDesc },
    { page: 'map', icon: 'map', label: t.map, desc: t.mapDesc },
    { page: 'assistant', icon: 'mic', label: t.voiceAssistant, desc: t.assistantDesc },
    { page: 'navigation', icon: 'nav', label: t.navigation, desc: t.navDesc },
  ] as const
  return (
    <>
      <Title>{t.slogan}</Title>
      <div className="grid grid-cols-1 gap-3">
        {tiles.map((x, i) => (
          <button key={x.page} type="button" className="btn min-h-24 !justify-start !text-left"
            onClick={() => { say(x.label); go(x.page) }}>
            <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-xl text-[#12343b] ${tint[i]}`}><Icon name={x.icon} size="2rem" /></span>
            <span className="min-w-0 break-words hyphens-auto"><span className="block text-2xl">{x.label}</span><span className="block text-base font-normal">{x.desc}</span></span>
          </button>
        ))}
      </div>
      <button type="button" className="btn" onClick={() => say(`${t.welcome} ${t.safety}`)}>{t.howTo}: {t.listen}</button>
      <p className="warning">{t.safety}</p>
    </>
  )
}
