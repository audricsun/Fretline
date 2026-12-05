import { useEffect, useRef } from 'react'
import {
  Guitar,
  LoaderCircle,
  Mic,
  Pause,
  Play,
  Repeat2,
  Square,
  Timer,
  Volume2,
  VolumeX
} from 'lucide-react'
import type { Score } from '../lib/score'
import type { LoopRange } from '../lib/audio'
import { formatTime } from '../lib/format'
import { TunerPanel } from './TunerPanel'

interface TransportProps {
  score: Score | null
  isPlaying: boolean
  preparing: boolean
  playhead: number
  speed: number
  volume: number
  metronome: boolean
  loopEnabled: boolean
  loopRange: LoopRange | null
  listenMode: boolean
  tunerOpen: boolean
  onTogglePlay: () => void
  onStop: () => void
  onSeek: (seconds: number) => void
  onSpeedChange: (speed: number) => void
  onVolumeChange: (volume: number) => void
  onToggleMetronome: () => void
  onToggleLoop: () => void
  onToggleListen: () => void
  onToggleTuner: () => void
}

export function Transport({
  score,
  isPlaying,
  preparing,
  playhead,
  speed,
  volume,
  metronome,
  loopEnabled,
  loopRange,
  listenMode,
  tunerOpen,
  onTogglePlay,
  onStop,
  onSeek,
  onSpeedChange,
  onVolumeChange,
  onToggleMetronome,
  onToggleLoop,
  onToggleListen,
  onToggleTuner
}: TransportProps): React.JSX.Element {
  const barRef = useRef<HTMLDivElement | null>(null)
  const tunerRef = useRef<HTMLDivElement | null>(null)
  const draggingRef = useRef(false)
  const duration = score?.duration ?? 0
  const progress = duration > 0 ? Math.min(1, Math.max(0, playhead / duration)) : 0
  const effectiveBpm = score ? Math.round(score.bpm * speed) : 0

  useEffect(() => {
    if (!tunerOpen) return
    const handlePointerDown = (event: PointerEvent): void => {
      if (!tunerRef.current?.contains(event.target as Node)) onToggleTuner()
    }
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onToggleTuner()
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKey)
    }
  }, [onToggleTuner, tunerOpen])

  const seekFromClientX = (clientX: number): void => {
    const element = barRef.current
    if (!element || duration <= 0) return
    const rect = element.getBoundingClientRect()
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
    onSeek(ratio * duration)
  }

  const loopLeft = loopRange && duration > 0 ? (loopRange.start / duration) * 100 : 0
  const loopWidth =
    loopRange && duration > 0 ? ((loopRange.end - loopRange.start) / duration) * 100 : 0

  return (
    <footer className={`transport ${tunerOpen ? 'has-tuner' : ''}`}>
      <div
        className="transport-progress"
        ref={barRef}
        role="slider"
        tabIndex={0}
        aria-label="Playback position"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(playhead)}
        aria-valuetext={formatTime(playhead, true)}
        onPointerDown={(event) => {
          draggingRef.current = true
          event.currentTarget.setPointerCapture(event.pointerId)
          seekFromClientX(event.clientX)
        }}
        onPointerMove={(event) => {
          if (!draggingRef.current || event.buttons !== 1) return
          seekFromClientX(event.clientX)
        }}
        onPointerUp={(event) => {
          draggingRef.current = false
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId)
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft') {
            event.preventDefault()
            onSeek(Math.max(0, playhead - 2))
          } else if (event.key === 'ArrowRight') {
            event.preventDefault()
            onSeek(Math.min(duration, playhead + 2))
          } else if (event.key === 'Home') {
            event.preventDefault()
            onSeek(0)
          } else if (event.key === 'End') {
            event.preventDefault()
            onSeek(duration)
          }
        }}
      >
        <span className="transport-progress__rail" />
        {loopRange ? (
          <span
            className="transport-progress__loop"
            style={{ left: `${loopLeft}%`, width: `${loopWidth}%` }}
          />
        ) : null}
        <span className="transport-progress__fill" style={{ width: `${progress * 100}%` }} />
        <span className="transport-progress__thumb" style={{ left: `${progress * 100}%` }} />
      </div>

      <div className="transport-inner">
        <div className="transport-start">
          <button
            type="button"
            className={`play-button ${isPlaying ? 'is-playing' : ''}`}
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause' : preparing ? 'Loading instruments' : 'Play'}
            aria-busy={preparing && !isPlaying}
            title={
              isPlaying
                ? 'Pause (Space)'
                : preparing
                  ? 'Loading sampled instruments…'
                  : 'Play (Space)'
            }
          >
            {isPlaying ? (
              <Pause size={22} fill="currentColor" />
            ) : preparing ? (
              <LoaderCircle size={21} className="spin" />
            ) : (
              <Play size={22} fill="currentColor" />
            )}
          </button>
          <button type="button" className="transport-icon" onClick={onStop} title="Stop">
            <Square size={13} fill="currentColor" />
          </button>
          <div className="transport-time">
            <span>{formatTime(playhead, true)}</span>
            <span className="transport-time__total">/ {formatTime(duration)}</span>
          </div>
        </div>

        <div className="transport-tempo">
          <div className="transport-tempo__readout">
            <span className="mini-label">Tempo</span>
            <strong>
              {effectiveBpm || '—'} <small>BPM</small>
            </strong>
          </div>
          <input
            type="range"
            min={0.5}
            max={1.5}
            step={0.05}
            value={speed}
            onChange={(event) => onSpeedChange(Number(event.target.value))}
            onDoubleClick={() => onSpeedChange(1)}
            aria-label="Playback speed"
            className="slider slider--tempo"
          />
          <span className="transport-tempo__percent">{Math.round(speed * 100)}%</span>
        </div>

        <div className="transport-actions">
          <button
            type="button"
            className={`transport-toggle ${loopEnabled ? 'is-active' : ''}`}
            onClick={onToggleLoop}
            title="Loop the current measure (L)"
            aria-pressed={loopEnabled}
          >
            <Repeat2 size={16} />
            <span>Loop</span>
          </button>
          <button
            type="button"
            className={`transport-toggle ${metronome ? 'is-active' : ''}`}
            onClick={onToggleMetronome}
            title="Metronome (M)"
            aria-pressed={metronome}
          >
            <Timer size={16} />
            <span>Click</span>
          </button>

          <div className="tuner-control" ref={tunerRef}>
            <button
              type="button"
              className={`transport-toggle ${tunerOpen ? 'is-active' : ''}`}
              onClick={onToggleTuner}
              title="Tuner"
              aria-pressed={tunerOpen}
            >
              <Guitar size={16} />
              <span>Tune</span>
            </button>
            {tunerOpen ? <TunerPanel onClose={onToggleTuner} /> : null}
          </div>

          <div className="volume-control">
            <button
              type="button"
              className="volume-control__icon"
              onClick={() => onVolumeChange(volume > 0 ? 0 : 0.8)}
              aria-label={volume > 0 ? 'Mute' : 'Unmute'}
            >
              {volume > 0 ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              onChange={(event) => onVolumeChange(Number(event.target.value))}
              aria-label="Volume"
              className="slider slider--volume"
            />
          </div>

          <button
            type="button"
            className={`listen-toggle ${listenMode ? 'is-active' : ''}`}
            onClick={onToggleListen}
            aria-pressed={listenMode}
          >
            <Mic size={16} />
            <span>{listenMode ? 'Following' : 'Auto Follow'}</span>
          </button>
        </div>
      </div>
    </footer>
  )
}
