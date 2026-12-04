import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { RefreshCw, X } from 'lucide-react'
import {
  GuitarListener,
  type ListenerStatus,
  type PitchReading
} from '../lib/listener'
import { midiNoteLabel } from '../lib/theory'

type TunerInstrument = 'guitar' | 'ukulele'

interface StringTarget {
  midi: number
  label: string
  frequency: number
}

const TUNER_STORAGE_KEY = 'fretline:v1:tuner-instrument'

const GUITAR_TARGETS: StringTarget[] = [40, 45, 50, 55, 59, 64].map(tunerTarget)
const UKULELE_TARGETS: StringTarget[] = [67, 60, 64, 69].map(tunerTarget)

function tunerTarget(midi: number): StringTarget {
  return {
    midi,
    label: midiNoteLabel(midi),
    frequency: 440 * 2 ** ((midi - 69) / 12)
  }
}

function noteParts(label: string): { note: string; octave: string } {
  const match = /^([A-G]#?)(-?\d+)$/.exec(label)
  return match ? { note: match[1], octave: match[2] } : { note: label, octave: '' }
}

function levelToMeter(level: number): number {
  if (level <= 1e-7) return 0
  const db = 20 * Math.log10(level)
  return Math.max(0, Math.min(1, (db + 58) / 40))
}

interface TunerPanelProps {
  onClose: () => void
}

export function TunerPanel({ onClose }: TunerPanelProps): React.JSX.Element {
  const [instrument, setInstrument] = useState<TunerInstrument>(() =>
    window.localStorage.getItem(TUNER_STORAGE_KEY) === 'ukulele' ? 'ukulele' : 'guitar'
  )
  const [reading, setReading] = useState<PitchReading | null>(null)
  const [status, setStatus] = useState<ListenerStatus>('idle')
  const [message, setMessage] = useState<string | null>(null)
  const [level, setLevel] = useState(0)
  const listenerRef = useRef<GuitarListener | null>(null)

  useEffect(() => {
    window.localStorage.setItem(TUNER_STORAGE_KEY, instrument)
    setReading(null)
  }, [instrument])

  const start = useCallback(() => {
    if (listenerRef.current) return
    const listener = new GuitarListener({
      onReading: setReading,
      onLevel: (next) => setLevel(levelToMeter(next)),
      onStatus: (nextStatus, nextMessage) => {
        setStatus(nextStatus)
        setMessage(nextMessage ?? null)
      }
    })
    listenerRef.current = listener
    void listener.start()
  }, [])

  useEffect(() => {
    start()
    return () => {
      listenerRef.current?.stop()
      listenerRef.current = null
    }
  }, [start])

  const retry = useCallback(() => {
    listenerRef.current?.stop()
    listenerRef.current = null
    setReading(null)
    setMessage(null)
    setStatus('idle')
    start()
  }, [start])

  const targets = instrument === 'guitar' ? GUITAR_TARGETS : UKULELE_TARGETS

  const match = useMemo(() => {
    if (!reading) return null
    const midiFloat = 69 + 12 * Math.log2(reading.frequency / 440)
    let target: StringTarget | null = null
    let distance = Number.POSITIVE_INFINITY
    for (const candidate of targets) {
      const candidateDistance = Math.abs(midiFloat - candidate.midi)
      if (candidateDistance < distance) {
        distance = candidateDistance
        target = candidate
      }
    }
    if (!target || distance > 2.5) return null
    return {
      target,
      cents: Math.round((midiFloat - target.midi) * 100)
    }
  }, [reading, targets])

  const inTune = Boolean(match && Math.abs(match.cents) <= 5)
  const needle = match ? Math.max(-50, Math.min(50, match.cents)) / 50 : 0
  const displayLabel = match
    ? match.target.label
    : reading
      ? midiNoteLabel(reading.midi)
      : null
  const displayNote = displayLabel ? noteParts(displayLabel) : null

  let statusText = 'Play a string'
  let statusTone = ''
  if (status === 'requesting') {
    statusText = 'Requesting microphone…'
  } else if (status === 'calibrating') {
    statusText = 'Calibrating…'
  } else if (status === 'denied' || status === 'error') {
    statusText = message ?? 'Microphone unavailable'
    statusTone = 'is-error'
  } else if (match && inTune) {
    statusText = 'In tune'
    statusTone = 'is-tuned'
  } else if (match) {
    statusText = match.cents < 0 ? 'Tune up' : 'Tune down'
    statusTone = match.cents < 0 ? 'is-flat' : 'is-sharp'
  } else if (reading) {
    statusText = `Detected ${midiNoteLabel(reading.midi)}`
  } else if (status === 'listening') {
    statusText = 'Play a string'
  }

  const microphoneBlocked = status === 'denied' || status === 'error'

  return (
    <div className="tuner-popover" role="dialog" aria-label="Tuner">
      <div className="tuner-head">
        <div>
          <span className="tuner-kicker">Tuner</span>
          <strong>{instrument === 'guitar' ? 'Guitar' : 'Ukulele'}</strong>
        </div>
        <button type="button" className="tuner-close" onClick={onClose} aria-label="Close tuner">
          <X size={14} />
        </button>
      </div>

      <div className="tuner-modes" role="group" aria-label="Instrument">
        <button
          type="button"
          className={instrument === 'guitar' ? 'is-active' : ''}
          onClick={() => setInstrument('guitar')}
          aria-pressed={instrument === 'guitar'}
        >
          Guitar
        </button>
        <button
          type="button"
          className={instrument === 'ukulele' ? 'is-active' : ''}
          onClick={() => setInstrument('ukulele')}
          aria-pressed={instrument === 'ukulele'}
        >
          Ukulele
        </button>
      </div>

      <div className="tuner-readout">
        <div className="tuner-note">
          <strong>{displayNote?.note ?? '—'}</strong>
          <span>{displayNote?.octave ?? ''}</span>
        </div>
        <div className={`tuner-status ${statusTone}`}>{statusText}</div>
      </div>

      <div className="tuner-gauge" aria-hidden="true">
        <span className="tuner-gauge__track" />
        <span className="tuner-gauge__center" />
        <span
          className={`tuner-gauge__needle ${inTune ? 'is-tuned' : ''}`}
          style={{ left: `${50 + needle * 50}%`, opacity: match ? 1 : 0 }}
        />
        <span className="tuner-gauge__labels">
          <span>-50</span>
          <span>0</span>
          <span>+50</span>
        </span>
      </div>

      <div
        className="tuner-strings"
        style={{ gridTemplateColumns: `repeat(${targets.length}, minmax(0, 1fr))` }}
      >
        {targets.map((target) => {
          const active = match?.target.midi === target.midi
          const tuned = active && inTune
          const parts = noteParts(target.label)
          return (
            <div
              key={target.midi}
              className={`tuner-string ${active ? 'is-active' : ''} ${tuned ? 'is-tuned' : ''}`}
            >
              <span>{parts.note}</span>
              {active ? (
                <small>
                  {match.cents > 0 ? '+' : ''}
                  {match.cents}¢
                </small>
              ) : (
                <small>{parts.octave}</small>
              )}
            </div>
          )
        })}
      </div>

      <div className="tuner-footer">
        <span className="tuner-level" aria-hidden="true">
          <i style={{ width: `${Math.round(level * 100)}%` }} />
        </span>
        <span>
          {reading
            ? `${reading.frequency.toFixed(1)} Hz`
            : status === 'listening'
              ? 'Listening'
              : 'Microphone'}
        </span>
      </div>

      {microphoneBlocked ? (
        <button type="button" className="tuner-retry" onClick={retry}>
          <RefreshCw size={11} /> Try microphone again
        </button>
      ) : null}
    </div>
  )
}
