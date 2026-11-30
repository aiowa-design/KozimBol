import { useApp } from './app-context.tsx'
import { Icon } from './components/ui.tsx'
import { Home } from './pages/Home.tsx'
import { Camera } from './pages/Camera.tsx'
import { MapPage } from './pages/MapPage.tsx'
import { Assistant } from './pages/Assistant.tsx'
import { Navigation } from './pages/Navigation.tsx'
import { Profile } from './pages/Profile.tsx'

const PAGES = { home: Home, camera: Camera, map: MapPage, assistant: Assistant, navigation: Navigation, profile: Profile }

export function App() {
  const { t, lang, setLang, page, go, say, online, announcement, listening, startListening, stopListening } = useApp()
  const Page = PAGES[page]
  const tabs = [
    ['home', 'home', t.home], ['camera', 'camera', t.camera], ['map', 'map', t.map],
    ['assistant', 'mic', t.assistant], ['profile', 'user', t.profile],
  ] as const

  return (
    <div className="mx-auto min-h-dvh max-w-xl">
      <header className="flex items-center justify-between gap-2 p-3">
        <a href="#/" aria-label={`KozimBol — ${t.home}`} className="flex items-center gap-2 text-xl font-black">
          <img src="/logo.png" alt="" width="900" height="242" className="h-auto w-40 min-w-0 shrink rounded-xl bg-white p-1" />
        </a>
        <div className="flex gap-2">
          <button type="button" className="btn !w-auto shrink-0 !px-3 !text-base" aria-label={t.switchLang} onClick={() => setLang(lang === 'kk' ? 'ru' : 'kk')}>{t.langShort}</button>
          <button type="button" className="btn !w-auto shrink-0 !px-3" aria-label={t.settings} onClick={() => { say(t.settings); go('profile') }}>
            <Icon name="gear" />
          </button>
        </div>
      </header>

      <div aria-hidden="true" className="mx-3 mb-3 h-1.5 rounded-full bg-linear-to-r from-sky via-lilac to-mint" />

      {!online && <div role="alert" className="warning mx-3 bg-warn text-on-warn">{t.offline}</div>}

      <main className="flex flex-col gap-3 px-3 pb-56">
        <Page key={page} />
      </main>

      <div aria-live="assertive" className="sr-only">{announcement}</div>

      <div className="fixed inset-x-0 bottom-0 z-10 mx-auto max-w-xl bg-bg pb-[env(safe-area-inset-bottom)]">
        {page !== 'assistant' && (
          <div className="px-3 pt-2">
            <button type="button" className="btn btn-primary" aria-pressed={listening} onClick={() => (listening ? stopListening() : startListening())}>
              <Icon name="mic" /> {listening ? t.listening : t.speak}
            </button>
          </div>
        )}
        <nav aria-label="KozimBol" className="grid grid-cols-5 border-t-2 border-teal mt-2">
          {tabs.map(([id, icon, label]) => (
            <a key={id} href={id === 'home' ? '#/' : `#/${id}`} aria-current={page === id ? 'page' : undefined}
              onClick={() => say(label)}
              className={`flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-center text-[min(0.72rem,13px)] font-bold break-words ${page === id ? 'bg-teal text-on-teal' : ''}`}>
              <Icon name={icon} />
              {label}
            </a>
          ))}
        </nav>
      </div>
    </div>
  )
}
