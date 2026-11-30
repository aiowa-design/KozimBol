import { createRoot } from 'react-dom/client'
import { AppProvider } from './app-context.tsx'
import { App } from './App.tsx'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <AppProvider>
    <App />
  </AppProvider>,
)

if ('serviceWorker' in navigator && location.hostname !== '') {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => {}))
}
