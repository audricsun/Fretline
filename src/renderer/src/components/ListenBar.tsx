import { useEffect, useState } from 'react'
import {
  Check,
  Mic,
  Repeat2,
  RotateCcw,
  SkipForward,
  TriangleAlert,
  Volume2,
  X
} from 'lucide-react'
import type { Score, ScoreEvent } from '../lib/score'
import { eventTitle } from '../lib/format'
import { useFollowMode } from '../hooks/useFollowMode'

interface ListenBarProps {
  enabled: boolean
  score: Score | null
  target: ScoreEvent | null
  practiceIndex: number
  practiceLoop: boolean
  complete: boolean
  onToggle: (enabled: boolean) => void
  onToggleLoop: () => void
  onAdvance: () => void
  onRestart: () => void
  onPreview: (event: ScoreEvent) => void
}

export function ListenBar({
  enabled,
  score,
  target,
  practiceIndex,
  practiceLoop,
  complete,
  onToggle,
  onToggleLoop,
  onAdvance,
  onRestart,
  onPreview
}: ListenBarProps): React.JSX.Element | null {
  const follow = useFollowMode({ enabled, target, onAdvance })
  const [flash, setFlash] = useState(false)

  useEffect(() => {
    if (!follow.matchedAt) return
    setFlash(true)
    const timer = window.setTimeout(() => setFlash(false), 900)
    return () => window.clearTimeout(timer)
  }, [follow.matchedAt])

  if (!enabled) return null

  const total = score?.events.length ?? 0
  const status =
    follow.status === 'requesting'
      ? 'Waiting for microphone'
      : follow.status === 'calibrating'
        ? 'Listening to the room'
        : follow.status === 'denied'
          ? 'Microphone blocked'
          : follow.status === 'error'
            ? 'Microphone error'
            : flash
              ? 'That’s it'
              : 'Listening'

  const instruction = complete
    ? 'Take complete'
    : follow.hint && !flash
      ? `Heard ${follow.hint.heard} — aim for ${follow.hint.expected}`
      : target
        ? target.midiNotes.length > 1
          ? 'Strum the target chord'
          : 'Play the highlighted note'
        : 'Pick a spot in the score'

  const handlePreview = (): void => {
    if (!target) return
    follow.suppress(1100)
    onPreview(target)
  }

  const handleRetry = (): void => {
    onToggle(false)
    window.setTimeout(() => onToggle(true), 220)
  }

  return (
    <div className="listen-bar">
      <div className="listen-bar__status">
        <span className={`status-dot status-dot--${follow.status}`} />
        <span className="listen-bar__state">{status}</span>
        <div className={`level-meter ${flash ? 'is-hit' : ''}`} aria-hidden="true">
          {Array.from({ length: 10 }, (_, index) => (
            <span key={index} className={index < Math.round(follow.level * 10) ? 'is-lit' : ''} />
          ))}
        </div>
      </div>

      <div className="listen-bar__target">
        <span className="mini-label">Target</span>
        <strong>{complete ? 'Complete' : eventTitle(target)}</strong>
        <span className="listen-bar__notes">
          {complete
            ? 'Every note landed'
            : `${target?.noteNames.join(' · ') ?? '—'} · ${Math.min(practiceIndex + 1, total)}/${total}`}
        </span>
      </div>

      <div className="listen-bar__heard">
        <span className="mini-label">Heard</span>
        <span className={`listen-bar__detected ${follow.detected ? 'has-note' : ''}`}>
          {follow.detected
            ? `${follow.detected.noteName}${
                follow.detected.cents === 0
                  ? ''
                  : ` ${follow.detected.cents > 0 ? '+' : ''}${follow.detected.cents}¢`
              }`
            : '—'}
        </span>
        <span className="listen-bar__tip">{instruction}</span>
      </div>

      {follow.status === 'denied' || follow.status === 'error' ? (
        <div className="listen-bar__error">
          <TriangleAlert size={14} />
          <span>{follow.message ?? 'The microphone could not be opened.'}</span>
          <button type="button" className="text-button" onClick={handleRetry}>
            Retry
          </button>
        </div>
      ) : (
        <div className="listen-bar__actions">
          <button
            type="button"
            className="button button--ghost button--tiny"
            onClick={handlePreview}
            disabled={!target || complete}
            title="Hear the target"
          >
            <Volume2 size={13} />
            Hear it
          </button>
          <button
            type="button"
            className="button button--ghost button--tiny"
            onClick={onAdvance}
            disabled={complete}
            title="Skip this note"
          >
            <SkipForward size={13} />
            Skip
          </button>
          <button
            type="button"
            className="icon-button icon-button--tiny"
            onClick={onRestart}
            title="Restart the take"
          >
            <RotateCcw size={13} />
          </button>
          <button
            type="button"
            className={`icon-button icon-button--tiny ${practiceLoop ? 'is-active' : ''}`}
            onClick={onToggleLoop}
            title="Loop the take"
          >
            <Repeat2 size={13} />
          </button>
          <button
            type="button"
            className="icon-button icon-button--tiny"
            onClick={() => onToggle(false)}
            title="Turn off Auto Follow"
          >
            <X size={14} />
          </button>
          {flash ? <Check size={15} className="listen-bar__check" /> : null}
        </div>
      )}
    </div>
  )
}
