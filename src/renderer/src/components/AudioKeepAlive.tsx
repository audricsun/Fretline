import { useEffect } from 'react'
import * as Tone from 'tone'

/**
 * WKWebView tears down the app's CoreAudio output when it has been idle for
 * long enough. After that, the transport still advances and Web Audio nodes
 * still fire, but nothing reaches the speakers until the whole app is
 * relaunched. A silent looping <audio> element keeps the OS audio session open
 * so playback never goes dormant.
 *
 * The samples are real zero PCM at full volume rather than a muted element:
 * WebKit can optimise muted media away, which would defeat the purpose.
 */
function silentWavUrl(seconds = 1, sampleRate = 8000): string {
  const sampleCount = Math.floor(seconds * sampleRate)
  const bytes = 44 + sampleCount * 2
  const buffer = new ArrayBuffer(bytes)
  const view = new DataView(buffer)
  const writeText = (offset: number, text: string): void => {
    for (let index = 0; index < text.length; index++) {
      view.setUint8(offset + index, text.charCodeAt(index))
    }
  }

  writeText(0, 'RIFF')
  view.setUint32(4, bytes - 8, true)
  writeText(8, 'WAVE')
  writeText(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeText(36, 'data')
  view.setUint32(40, sampleCount * 2, true)

  return URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }))
}

export function AudioKeepAlive(): null {
  useEffect(() => {
    const url = silentWavUrl()
    const audio = new Audio(url)
    audio.loop = true
    audio.volume = 1
    audio.preload = 'auto'

    const tryPlay = (): void => {
      if (!audio.paused) return
      void audio.play().catch(() => {
        // Autoplay is blocked until the first user gesture; tryPlay runs again
        // from the pointer/key listeners below.
      })
    }

    tryPlay()

    const onGesture = (): void => tryPlay()
    const onWake = (): void => {
      if (document.hidden) return
      tryPlay()
      // Safari can put the Web Audio context into an "interrupted" state after
      // sleep; resuming on wake keeps the transport audible.
      void Tone.start().catch(() => undefined)
    }

    window.addEventListener('pointerdown', onGesture)
    window.addEventListener('keydown', onGesture)
    document.addEventListener('visibilitychange', onWake)
    window.addEventListener('focus', onWake)
    window.addEventListener('pageshow', onWake)

    return () => {
      window.removeEventListener('pointerdown', onGesture)
      window.removeEventListener('keydown', onGesture)
      document.removeEventListener('visibilitychange', onWake)
      window.removeEventListener('focus', onWake)
      window.removeEventListener('pageshow', onWake)
      audio.pause()
      audio.src = ''
      URL.revokeObjectURL(url)
    }
  }, [])

  return null
}
