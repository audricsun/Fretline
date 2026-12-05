import { createRoot } from 'react-dom/client'
import '@fontsource-variable/fraunces/full.css'
import '@fontsource-variable/instrument-sans'
import '@fontsource-variable/jetbrains-mono'
import './styles.css'
import App from './App'
import { AudioKeepAlive } from './components/AudioKeepAlive'
import { desktop } from './lib/desktop'

const SETTINGS_IMPORTED_KEY = 'fretline:migration:v1:settings-imported'

async function importLegacySettings(): Promise<void> {
  if (window.localStorage.getItem(SETTINGS_IMPORTED_KEY) === '1') return
  try {
    const raw = await desktop.app.legacySettings()
    if (!raw) return
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!key.startsWith('fretline:') || typeof value !== 'string') continue
      window.localStorage.setItem(key, value)
    }
    window.localStorage.setItem(SETTINGS_IMPORTED_KEY, '1')
  } catch {
    // Settings migration is best-effort; a fresh profile is still usable.
  }
}

async function boot(): Promise<void> {
  await importLegacySettings()
  const container = document.getElementById('root')
  if (!container) throw new Error('Root element not found')
  createRoot(container).render(
    <>
      <AudioKeepAlive />
      <App />
    </>
  )
}

void boot()
