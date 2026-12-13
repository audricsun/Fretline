import { Download, RefreshCw, X } from 'lucide-react'
import Markdown from 'react-markdown'
import type { useUpdater } from '../hooks/useUpdater'

interface UpdateBannerProps {
  updater: ReturnType<typeof useUpdater>
}

export function UpdateBanner({ updater }: UpdateBannerProps): React.JSX.Element | null {
  const { update, installing, progress, installed, error, install, restart, dismiss } = updater
  if (!update && !error) return null

  const percent =
    progress?.total && progress.total > 0
      ? Math.min(100, Math.round((progress.downloaded / progress.total) * 100))
      : null

  return (
    <aside className="update-banner" aria-live="polite">
      <button type="button" className="update-banner__close" onClick={dismiss} aria-label="Dismiss">
        <X size={14} />
      </button>
      {error ? (
        <>
          <strong>Update failed</strong>
          <p>{error}</p>
        </>
      ) : installed ? (
        <>
          <strong>Fretline is ready to restart</strong>
          <p>The update is installed. Restart to start using it.</p>
          <button type="button" className="update-banner__action" onClick={() => void restart()}>
            <RefreshCw size={14} /> Restart now
          </button>
        </>
      ) : (
        <>
          <strong>Fretline {update?.version} is available</strong>
          {update?.body ? (
            <div className="update-banner__notes">
              <Markdown>{update.body}</Markdown>
            </div>
          ) : null}
          {installing ? (
            <p>
              Downloading update…
              {percent !== null ? ` ${percent}%` : ''}
            </p>
          ) : (
            <button type="button" className="update-banner__action" onClick={() => void install()}>
              <Download size={14} /> Download and install
            </button>
          )}
        </>
      )}
    </aside>
  )
}
