import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import {
  COMMON_POSITIONS,
  POSITION_CATALOG,
  QUALITY_LABELS,
  filterPositions,
  positionLabel,
  positionShortLabel,
  stringCountFor,
  toTabPositions,
  type PositionInstrument,
  type PositionQuality
} from '../lib/positions'
import { pcName } from '../lib/theory'
import { ChordDiagram } from './ChordDiagram'

interface PositionExplorerProps {
  initialInstrument: PositionInstrument
  initialPosition: number | null
  onClose: () => void
}

const QUALITY_ORDER: PositionQuality[] = ['major', 'minor', '7', 'maj7', 'm7']
const ROOTS = Array.from({ length: 12 }, (_, index) => index)

export function PositionExplorer({
  initialInstrument,
  initialPosition,
  onClose
}: PositionExplorerProps): React.JSX.Element {
  const [instrument, setInstrument] = useState<PositionInstrument>(initialInstrument)
  const [position, setPosition] = useState<number | 'all'>(initialPosition ?? 'all')
  const [root, setRoot] = useState<number | 'all'>('all')
  const [quality, setQuality] = useState<PositionQuality | 'all'>('all')

  useEffect(() => {
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose])

  const positionOptions = useMemo(() => {
    const values = [...COMMON_POSITIONS]
    if (initialPosition !== null && !values.includes(initialPosition)) values.push(initialPosition)
    return values.sort((a, b) => a - b)
  }, [initialPosition])

  const qualities = useMemo(() => {
    const present = new Set(
      POSITION_CATALOG.filter((voicing) => voicing.instrument === instrument).map(
        (voicing) => voicing.quality
      )
    )
    return QUALITY_ORDER.filter((name) => present.has(name))
  }, [instrument])

  const positions = useMemo(
    () => filterPositions({ instrument, position, root, quality }),
    [instrument, position, root, quality]
  )

  const positionSummary = position === 'all' ? 'All positions' : positionLabel(position)
  const rootSummary = root === 'all' ? 'All roots' : pcName(root)
  const qualitySummary = quality === 'all' ? 'All qualities' : QUALITY_LABELS[quality]

  return createPortal(
    <div
      className="positions-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="positions-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Position explorer"
      >
        <aside className="positions-side">
          <div className="positions-side__head">
            <span className="eyebrow">Position explorer</span>
            <h3>Browse voicings</h3>
            <p>Common shapes at the hand positions players use most.</p>
          </div>

          <div className="positions-side__section">
            <span className="positions-side__label">Instrument</span>
            <div className="positions-instruments" role="group" aria-label="Instrument">
              {(['guitar', 'ukulele'] as PositionInstrument[]).map((name) => (
                <button
                  key={name}
                  type="button"
                  className={`positions-instrument ${instrument === name ? 'is-active' : ''}`}
                  onClick={() => {
                    setInstrument(name)
                    setQuality('all')
                  }}
                  aria-pressed={instrument === name}
                >
                  {name === 'guitar' ? 'Guitar' : 'Ukulele'}
                </button>
              ))}
            </div>
          </div>

          <div className="positions-side__section">
            <span className="positions-side__label">Position</span>
            <div className="positions-options">
              <button
                type="button"
                className={position === 'all' ? 'is-active' : ''}
                onClick={() => setPosition('all')}
              >
                All positions
              </button>
              {positionOptions.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={position === value ? 'is-active' : ''}
                  onClick={() => setPosition(value)}
                >
                  {value === 0 ? 'Open' : positionShortLabel(value)}
                </button>
              ))}
            </div>
          </div>

          <div className="positions-side__section">
            <span className="positions-side__label">Quality</span>
            <div className="positions-options">
              <button
                type="button"
                className={quality === 'all' ? 'is-active' : ''}
                onClick={() => setQuality('all')}
              >
                All qualities
              </button>
              {qualities.map((name) => (
                <button
                  key={name}
                  type="button"
                  className={quality === name ? 'is-active' : ''}
                  onClick={() => setQuality(name)}
                >
                  {QUALITY_LABELS[name]}
                </button>
              ))}
            </div>
          </div>

          <div className="positions-side__section">
            <span className="positions-side__label">Root</span>
            <div className="positions-roots">
              <button
                type="button"
                className={root === 'all' ? 'is-active' : ''}
                onClick={() => setRoot('all')}
              >
                All
              </button>
              {ROOTS.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={root === value ? 'is-active' : ''}
                  onClick={() => setRoot(value)}
                >
                  {pcName(value)}
                </button>
              ))}
            </div>
          </div>

          <div className="positions-side__foot">
            <span>Standard tuning</span>
            <strong>{instrument === 'guitar' ? 'E A D G B E' : 'G C E A'}</strong>
          </div>
        </aside>

        <section className="positions-main">
          <header className="positions-main__head">
            <div>
              <span className="eyebrow">
                {instrument === 'guitar' ? '6-string guitar' : 'Ukulele'} ·{' '}
                {positions.length === 1 ? '1 voicing' : `${positions.length} voicings`}
              </span>
              <h2>{instrument === 'guitar' ? 'Guitar' : 'Ukulele'} positions</h2>
              <p>
                {positionSummary} · {rootSummary} · {qualitySummary}
              </p>
            </div>
            <button
              type="button"
              className="settings-close"
              onClick={onClose}
              aria-label="Close positions"
            >
              <X size={14} />
            </button>
          </header>

          <div className="positions-grid">
            {positions.map((voicing) => (
              <figure className="chord-card positions-card" key={voicing.id}>
                <figcaption>
                  <strong>{voicing.name}</strong>
                  <span>
                    {voicing.position > 0
                      ? `${voicing.shapeName} · Capo ${voicing.position}`
                      : voicing.shapeName}
                  </span>
                </figcaption>
                <ChordDiagram
                  positions={toTabPositions(voicing)}
                  stringCount={stringCountFor(voicing.instrument)}
                  baseFret={voicing.position}
                  barreFrets={voicing.barreFrets}
                  size="sm"
                  showBaseFret={false}
                  label={`${voicing.name} ${voicing.shapeName}`}
                />
              </figure>
            ))}
            {positions.length === 0 ? (
              <p className="positions-empty">No positions match these filters yet.</p>
            ) : null}
          </div>
        </section>
      </div>
    </div>,
    document.body
  )
}
