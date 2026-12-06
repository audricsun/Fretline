import { useCallback, useEffect, useState } from 'react'
import { listen } from '@tauri-apps/api/event'
import type { UpdateChannel, UpdateInfo, UpdateProgress } from '../../../shared/types'
import { desktop } from '../lib/desktop'

export function useUpdater(): {
  update: UpdateInfo | null
  channel: UpdateChannel
  checking: boolean
  installing: boolean
  progress: UpdateProgress | null
  installed: boolean
  error: string | null
  check: () => Promise<void>
  setChannel: (channel: UpdateChannel) => Promise<void>
  install: () => Promise<void>
  restart: () => Promise<void>
  dismiss: () => void
} {
  const [update, setUpdate] = useState<UpdateInfo | null>(null)
  const [channel, setChannelState] = useState<UpdateChannel>('stable')
  const [checking, setChecking] = useState(false)
  const [installing, setInstalling] = useState(false)
  const [progress, setProgress] = useState<UpdateProgress | null>(null)
  const [installed, setInstalled] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let disposed = false
    void desktop.updater
      .channel()
      .then((value) => {
        if (!disposed) setChannelState(value)
      })
      .catch(() => {})
    return () => {
      disposed = true
    }
  }, [])

  useEffect(() => {
    let disposed = false
    const unlisteners: Array<() => void> = []
    void (async () => {
      const available = await listen<UpdateInfo>('update:available', (event) => {
        if (!disposed) setUpdate(event.payload)
      })
      const progressEvent = await listen<UpdateProgress>('update:progress', (event) => {
        if (!disposed) setProgress(event.payload)
      })
      const installedEvent = await listen('update:installed', () => {
        if (!disposed) {
          setInstalled(true)
          setInstalling(false)
        }
      })
      const errorEvent = await listen<string>('update:error', (event) => {
        if (!disposed) setError(event.payload)
      })
      if (disposed) {
        available()
        progressEvent()
        installedEvent()
        errorEvent()
      } else {
        unlisteners.push(available, progressEvent, installedEvent, errorEvent)
      }
    })()
    return () => {
      disposed = true
      unlisteners.forEach((unlisten) => unlisten())
    }
  }, [])

  const check = useCallback(async (): Promise<void> => {
    setChecking(true)
    setError(null)
    try {
      const info = await desktop.updater.check()
      setUpdate(info)
      if (!info) setInstalled(false)
    } catch (checkError) {
      setError(String(checkError))
    } finally {
      setChecking(false)
    }
  }, [])

  const setChannel = useCallback(
    async (next: UpdateChannel): Promise<void> => {
      setError(null)
      setUpdate(null)
      setInstalled(false)
      setProgress(null)
      try {
        await desktop.updater.setChannel(next)
        setChannelState(next)
        await check()
      } catch (channelError) {
        setError(String(channelError))
      }
    },
    [check]
  )

  const install = useCallback(async (): Promise<void> => {
    setInstalling(true)
    setError(null)
    setProgress(null)
    try {
      await desktop.updater.downloadAndInstall(setProgress)
    } catch (installError) {
      setError(String(installError))
      setInstalling(false)
    }
  }, [])

  const restart = useCallback(async (): Promise<void> => {
    await desktop.updater.restart()
  }, [])

  const dismiss = useCallback((): void => {
    setUpdate(null)
    setError(null)
    setInstalled(false)
    setProgress(null)
  }, [])

  return {
    update,
    channel,
    checking,
    installing,
    progress,
    installed,
    error,
    check,
    setChannel,
    install,
    restart,
    dismiss
  }
}
