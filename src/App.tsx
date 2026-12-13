import { useApp } from './app-context.tsx'
import { Icon } from './components/ui.tsx'
import { Home } from './pages/Home.tsx'
import { Camera } from './pages/Camera.tsx'
import { MapPage } from './pages/MapPage.tsx'
import { Assistant } from './pages/Assistant.tsx'
import { Navigation } from './pages/Navigation.tsx'
import { Profile } from './pages/Profile.tsx'
import { Onboarding } from './components/Onboarding.tsx'
import { FallAlarm } from './components/FallAlarm.tsx'

const PAGES = { home: Home, camera: Camera, map: MapPage, assistant: Assistant, navigation: Navigation, profile: Profile }

export function App() {
  const { t, page, go, say, online, announcement, listening, startListening, stopListening, settings } = useApp()
  const voiceMode = settings.simple
  const Page = PAGES[page]
  const settingsOpen = page === 'profile'
  const tab = (id: 'home' | 'camera' | 'map' | 'assistant', icon: 'home' | 'camera' | 'map' | 'chat', label: string) => (
    <a key={id} href={id === 'home' ? '#/' : `#/${id}`} aria-current={page === id ? 'page' : undefined} onClick={() => say(label)}
      className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl text-center text-[min(0.7rem,12px)] font-bold ${page === id ? 'text-accent' : ''}`}>
      <Icon name={icon} size="1.4rem" />
      {label}
    </a>
  )

  // Голосовой режим: нажатие на любое свободное место главного экрана тоже включает прослушивание.
  const tapAnywhere = (e: { target: EventTarget | null }) => {
    if (!voiceMode || page !== 'home' || !settings.onboarded) return
    if ((e.target as Element).closest('button, a, input, select, textarea, label, [role=dialog], [role=alertdialog]')) return
    if (listening) stopListening()
    else startListening()
  }

  return (
    <div className="mx-auto min-h-dvh max-w-xl" onClick={tapAnywhere}>
      <header className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-bg px-3 pb-2" style={{ paddingTop: 'max(.5rem, env(safe-area-inset-top))' }}>
        {settingsOpen || (voiceMode && page !== 'home') ? (
          settingsOpen ? (
            <button type="button" className="chip !border-0 !px-1" onClick={() => { say(t.back); history.length > 1 ? history.back() : go('home') }}>
              <Icon name="back" size="1.4rem" /> {t.back}
            </button>
          ) : (
            <button type="button" className="chip !border-0 !px-1" onClick={() => { say(t.home); go('home') }}>
              <Icon name="back" size="1.4rem" /> {t.toHome}
            </button>
          )
        ) : (
          <a href="#/" aria-label={`KozimBol — ${t.home}`}>
            <img src="/logo.png" alt="" width="900" height="242" className="logo h-auto w-32" />
          </a>
        )}
        {!settingsOpen && (
          <button type="button" className="grid h-12 w-12 place-items-center rounded-full bg-panel" aria-label={t.settings}
            onClick={() => { say(t.settings); go('profile') }}>
            <Icon name="gear" size="1.4rem" />
          </button>
        )}
      </header>

      {!online && <div role="alert" className="warning mx-3 mb-2 bg-warn text-on-warn">{t.offline}</div>}

      <main className={`flex flex-col gap-3 px-3 ${settingsOpen || voiceMode ? 'pb-8' : 'pb-32'}`}>
        <Page key={page} />
      </main>

      <div aria-live="assertive" className="sr-only">{announcement}</div>

      {!settingsOpen && !voiceMode && (
        <nav aria-label="KozimBol" className="fixed inset-x-0 bottom-0 z-10 mx-auto grid max-w-xl grid-cols-3 items-center border-t border-teal/30 bg-bg px-1 pt-1 pb-[max(.25rem,env(safe-area-inset-bottom))]">
          {tab('home', 'home', t.home)}
          <button type="button" aria-pressed={listening} aria-label={listening ? t.listening : t.speak}
            onClick={() => (listening ? stopListening() : startListening())}
            className={`mx-auto -mt-6 grid h-16 w-16 place-items-center rounded-full shadow-lg ${listening ? 'bg-accent text-on-accent' : 'bg-teal text-on-teal'}`}>
            <Icon name="mic" size="1.9rem" />
          </button>
          {tab('map', 'map', t.map)}
        </nav>
      )}
      <FallAlarm />
      {!settings.onboarded && <Onboarding />}
    </div>
  )
}
