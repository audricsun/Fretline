import { useEffect, useState } from 'react'
import {
  Check,
  Mic,
  MicOff,
  Repeat2,
  RotateCcw,
  SkipForward,
  TriangleAlert,
  Volume2
} from 'lucide-react'
import type { Score, ScoreEvent } from '../lib/score'
import { eventDetail, eventTitle, positionLabel } from '../lib/format'
import { useFollowMode } from '../hooks/useFollowMode'

interface ListenCoachProps {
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

export function ListenCoach({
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
}: ListenCoachProps): React.JSX.Element {
  const follow = useFollowMode({ enabled, target, onAdvance })
  const [flash, setFlash] = useState(false)

  useEffect(() => {
    if (!follow.matchedAt) return
    setFlash(true)
    const timer = window.setTimeout(() => setFlash(false), 900)
    return () => window.clearTimeout(timer)
  }, [follow.matchedAt])

  const total = score?.events.length ?? 0
  const progress = total > 0 ? Math.min(1, (practiceIndex + (complete ? 1 : 0)) / total) : 0

  const statusLabel = (() => {
    if (!enabled) return 'Off'
    if (follow.status === 'requesting') return 'Waiting for microphone…'
    if (follow.status === 'calibrating') return 'Listening to the room…'
    if (follow.status === 'denied') return 'Microphone blocked'
    if (follow.status === 'error') return 'Microphone error'
    if (flash) return 'That’s it — keep going'
    if (follow.detected) return 'Hearing your guitar'
    return 'Listening'
  })()

  const instruction = (() => {
    if (complete) return 'Take complete. Every note landed.'
    if (!target) return 'Choose a spot in the score to begin.'
    if (follow.hint && !flash)
      return `Heard ${follow.hint.heard} — aim for ${follow.hint.expected}.`
    if (target.midiNotes.length > 1) return 'Strum the highlighted chord. Any chord tone counts.'
    return 'Play the highlighted note.'
  })()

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
    <section className={`coach-card listen-card ${enabled ? 'is-listening' : ''}`}>
      <div className="card-heading">
        <div>
          <span className="eyebrow">Auto Follow</span>
          <h3>Your turn</h3>
        </div>
        <button
          type="button"
          className={`toggle-switch ${enabled ? 'is-on' : ''}`}
          aria-pressed={enabled}
          aria-label={enabled ? 'Turn off Auto Follow' : 'Turn on Auto Follow'}
          onClick={() => onToggle(!enabled)}
        >
          <span className="toggle-switch__knob" />
        </button>
      </div>

      {!enabled ? (
        <div className="listen-off">
          <div className="listen-off__icon">
            <Mic size={20} />
          </div>
          <p>
            The score waits for you. Play a note and the marker moves to the next one — staff and
            tab stay in step.
          </p>
          <button
            type="button"
            className="button button--brass button--full"
            onClick={() => onToggle(true)}
          >
            <Mic size={15} />
            Start Auto Follow
          </button>
          <span className="listen-off__hint">Microphone audio never leaves this Mac.</span>
        </div>
      ) : (
        <div className="listen-live">
          <div className="mic-status">
            <span className={`status-dot status-dot--${follow.status}`} />
            <span className="mic-status__text">{statusLabel}</span>
            <div className={`level-meter ${flash ? 'is-hit' : ''}`} aria-hidden="true">
              {Array.from({ length: 10 }, (_, index) => (
                <span
                  key={index}
                  className={index < Math.round(follow.level * 10) ? 'is-lit' : ''}
                />
              ))}
            </div>
          </div>

          {follow.status === 'denied' || follow.status === 'error' ? (
            <div className="listen-error">
              <TriangleAlert size={16} />
              <p>{follow.message ?? 'The microphone could not be opened.'}</p>
              <button type="button" className="text-button" onClick={handleRetry}>
                Try again
              </button>
            </div>
          ) : (
            <>
              <div className="target-block">
                <div className="target-block__top">
                  <span className="eyebrow">{complete ? 'Complete' : 'Target'}</span>
                  <span className="target-block__count">
                    {total > 0 ? `${Math.min(practiceIndex + 1, total)} / ${total}` : '—'}
                  </span>
                </div>
                {complete ? (
                  <div className="take-complete">
                    <Check size={26} />
                    <div>
                      <strong>Nice take.</strong>
                      <span>Every highlighted note was heard.</span>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="target-title">
                      <strong>{eventTitle(target)}</strong>
                      <span>{eventDetail(target)}</span>
                    </div>
                    <div className="target-notes">{target?.noteNames.join(' · ') || '—'}</div>
                    <div className="target-shape">
                      {target?.chord ? target.chordShape : positionLabel(target)}
                    </div>
                  </>
                )}
              </div>

              <p className={`listen-instruction ${follow.hint && !flash ? 'is-warning' : ''}`}>
                {instruction}
              </p>

              <div className="listen-progress" aria-hidden="true">
                <span style={{ width: `${progress * 100}%` }} />
              </div>

              <div className="listen-detected">
                <span className="listen-detected__label">In</span>
                <span className={`listen-detected__note ${follow.detected ? 'has-note' : ''}`}>
                  {follow.detected
                    ? `${follow.detected.noteName}${follow.detected.cents === 0 ? '' : ` ${follow.detected.cents > 0 ? '+' : ''}${follow.detected.cents}¢`}`
                    : '—'}
                </span>
                <span className="listen-detected__misses">
                  {follow.misses > 0
                    ? `${follow.misses} miss${follow.misses === 1 ? '' : 'es'}`
                    : 'clean so far'}
                </span>
              </div>

              <div className="listen-actions">
                <button
                  type="button"
                  className="button button--ghost button--tiny"
                  onClick={handlePreview}
                  disabled={!target || complete}
                  title="Hear the target note"
                >
                  <Volume2 size={14} />
                  Hear it
                </button>
                <button
                  type="button"
                  className="button button--ghost button--tiny"
                  onClick={onAdvance}
                  disabled={complete}
                  title="Skip this note"
                >
                  <SkipForward size={14} />
                  Skip
                </button>
                <button
                  type="button"
                  className="icon-button icon-button--tiny"
                  onClick={onRestart}
                  title="Start the take again"
                >
                  <RotateCcw size={14} />
                </button>
                <button
                  type="button"
                  className={`icon-button icon-button--tiny ${practiceLoop ? 'is-active' : ''}`}
                  onClick={onToggleLoop}
                  title="Loop the take"
                >
                  <Repeat2 size={14} />
                </button>
              </div>

              <p className="listen-tip">
                <MicOff size={12} /> No audio is recorded. Headphones make note detection cleaner.
              </p>
            </>
          )}
        </div>
      )}
    </section>
  )
}
