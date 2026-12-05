import { useEffect, useState } from 'react'
import type { AppInfo } from '../../../shared/types'
import { desktop } from '../lib/desktop'

let cached: AppInfo | null = null

/** App name and version, fetched once from the main process. */
export function useAppInfo(): AppInfo | null {
  const [info, setInfo] = useState<AppInfo | null>(cached)

  useEffect(() => {
    if (cached) {
      setInfo(cached)
      return
    }

    let cancelled = false
    desktop.app
      .info()
      .then((value) => {
        cached = value
        if (!cancelled) setInfo(value)
      })
      .catch(() => {
        // Version is optional chrome; keep the UI usable if it is unavailable.
      })

    return () => {
      cancelled = true
    }
  }, [])

  return info
}
