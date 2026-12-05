import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Guitar, LoaderCircle, MoveRight, Settings2, X, ZoomIn, ZoomOut } from 'lucide-react'
import type { LibraryEntry } from '../../../shared/types'
import type { Score, ScoreEvent } from '../lib/score'
import { renderScore, type ScoreLayout } from '../lib/notation'
import { midiNoteLabel } from '../lib/theory'
import { UKULELE_TUNING } from '../lib/fingering'
import type { PositionInstrument } from '../lib/positions'
import type { LoopRange } from '../lib/audio'
import { ChordDiagram } from './ChordDiagram'
import { PositionTrigger } from './PositionTrigger'
import { PositionExplorer } from './PositionExplorer'

interface ScoreViewProps {
  entry: LibraryEntry | null
  score: Score | null
  loading: boolean
  error: string | null
  isPlaying: boolean
  playhead: number
  listenMode: boolean
  practiceIndex: number
  loopRange: LoopRange | null
  zoom: number
  tabTextScale: number
  onZoomChange: (zoom: number) => void
  onTabTextScaleChange: (scale: number) => void
  onSeek: (seconds: number) => void
  onLoopMeasure: (measureIndex: number, startNewRound?: boolean) => void
}

interface AuthoredChordEntry {
  key: string
  name: string
  firstFret: number
  strings: number[]
  barreFrets: number[]
}

function findCurrentEvent(score: Score, playhead: number): ScoreEvent | null {
  let current: ScoreEvent | null = null
  for (const event of score.events) {
    if (event.startTime <= playhead + 0.025) current = event
    else break
  }
  return current
}

export function ScoreView({
  entry,
  score,
  loading,
  error,
  isPlaying,
  playhead,
  listenMode,
  practiceIndex,
  loopRange,
  zoom,
  tabTextScale,
  onZoomChange,
  onTabTextScaleChange,
  onSeek,
  onLoopMeasure
}: ScoreViewProps): React.JSX.Element {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const notationRef = useRef<HTMLDivElement | null>(null)
  const settingsRef = useRef<HTMLDivElement | null>(null)
  const chordsRef = useRef<HTMLDivElement | null>(null)
  const [width, setWidth] = useState(0)
  const [layout, setLayout] = useState<ScoreLayout | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [chordsOpen, setChordsOpen] = useState(false)
  const [positionsOpen, setPositionsOpen] = useState(false)
  const [positionFilter, setPositionFilter] = useState<number | null>(null)
  const [tabDraft, setTabDraft] = useState(tabTextScale)
  const shiftRoundRef = useRef(true)
  const renderWidth = width > 0 ? Math.round(width / zoom) : 0

  useEffect(() => {
    setTabDraft(tabTextScale)
  }, [tabTextScale])

  useEffect(() => {
    let shiftHeld = false
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Shift' || shiftHeld) return
      shiftHeld = true
      shiftRoundRef.current = true
    }
    const handleKeyUp = (event: KeyboardEvent): void => {
      if (event.key === 'Shift') shiftHeld = false
    }
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
    }
  }, [])

  const commitTabScale = useCallback(() => {
    if (Math.abs(tabDraft - tabTextScale) > 0.001) onTabTextScaleChange(tabDraft)
  }, [onTabTextScaleChange, tabDraft, tabTextScale])

  const closeSettings = useCallback(() => {
    commitTabScale()
    setSettingsOpen(false)
  }, [commitTabScale])

  useEffect(() => {
    if (!settingsOpen) return
    const handlePointerDown = (event: PointerEvent): void => {
      if (!settingsRef.current?.contains(event.target as Node)) closeSettings()
    }
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') closeSettings()
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKey)
    }
  }, [closeSettings, settingsOpen])

  useEffect(() => {
    if (!chordsOpen) return
    const handlePointerDown = (event: PointerEvent): void => {
      if (!chordsRef.current?.contains(event.target as Node)) setChordsOpen(false)
    }
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setChordsOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKey)
    }
  }, [chordsOpen])

  useEffect(() => {
    setChordsOpen(false)
    setPositionsOpen(false)
  }, [score])

  const targetEvent = listenMode ? (score?.events[practiceIndex] ?? null) : null
  const currentEvent = useMemo(() => {
    if (!score) return null
    if (listenMode) return targetEvent
    const sounding = findCurrentEvent(score, playhead)
    if (sounding) return sounding
    // Scores that open with rests still show their first note as the starting mark.
    if (playhead <= 0.001) return score.events[0] ?? null
    return null
  }, [score, listenMode, targetEvent, playhead])

  const activePosition = useMemo(() => {
    if (!currentEvent) return 0
    if (currentEvent.positionFret !== undefined) return currentEvent.positionFret
    const fretted = currentEvent.positions
      .map((position) => position.fret)
      .filter((fret) => fret > 0)
    if (fretted.length === 0) return 0
    const lowest = Math.min(...fretted)
    return lowest > 2 ? lowest : 0
  }, [currentEvent])

  const positionInstrument = useMemo<PositionInstrument>(() => {
    if (score?.tuning?.length === 4 && score.tuning[0] === UKULELE_TUNING[0]) return 'ukulele'
    return 'guitar'
  }, [score])

  const openPositions = useCallback((position: number | null) => {
    setPositionFilter(position)
    setPositionsOpen(true)
  }, [])

  const activeMeasureIndex = useMemo(() => {
    if (currentEvent) return currentEvent.measureIndex
    if (!score) return null
    for (let i = score.measures.length - 1; i >= 0; i--) {
      if (score.measures[i].startTime <= playhead) return i
    }
    return 0
  }, [score, currentEvent, playhead])

  const activeGeometry = currentEvent && layout ? layout.events[currentEvent.id] : null
  const activeMeasure =
    layout && activeMeasureIndex !== null
      ? (layout.measures.find((measure) => measure.index === activeMeasureIndex) ?? null)
      : null

  useEffect(() => {
    const element = stageRef.current
    if (!element) return
    const observer = new ResizeObserver((entries) => {
      const next = Math.floor(entries[0]?.contentRect.width ?? 0)
      setWidth((previous) => (Math.abs(previous - next) > 2 ? next : previous))
    })
    observer.observe(element)
    setWidth(Math.floor(element.clientWidth))
    return () => observer.disconnect()
  }, [entry?.id, loading, score])

  useEffect(() => {
    if (!score || renderWidth <= 0 || !notationRef.current) {
      setLayout(null)
      return
    }
    let cancelled = false
    const frame = window.requestAnimationFrame(() => {
      if (cancelled || !notationRef.current) return
      try {
        const next = renderScore(notationRef.current, score, { width: renderWidth, tabTextScale })
        setLayout(next)
      } catch (renderError) {
        console.error('Score render failed', renderError)
      }
    })
    return () => {
      cancelled = true
      window.cancelAnimationFrame(frame)
    }
  }, [score, renderWidth, tabTextScale])

  useEffect(() => {
    const element = scrollRef.current
    if (element) element.scrollTop = 0
  }, [entry?.id, score])

  useEffect(() => {
    if (!layout || !activeMeasure) return
    if (!isPlaying && !listenMode) return
    const container = scrollRef.current
    if (!container) return
    const top = activeMeasure.y * zoom - 14
    const bottom = (activeMeasure.y + activeMeasure.height) * zoom + 8
    const viewTop = container.scrollTop
    const viewBottom = viewTop + container.clientHeight
    if (top < viewTop + 8 || bottom > viewBottom - 12) {
      container.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
    }
  }, [layout, activeMeasure, isPlaying, listenMode, zoom])

  const handleClick = (event: React.MouseEvent<HTMLDivElement>): void => {
    if (!layout || !score || !stageRef.current) return
    const rect = stageRef.current.getBoundingClientRect()
    const x = (event.clientX - rect.left) / zoom
    const y = (event.clientY - rect.top) / zoom
    const measure = layout.measures.find(
      (candidate) =>
        x >= candidate.x - 10 &&
        x <= candidate.x + candidate.width + 10 &&
        y >= candidate.y &&
        y <= candidate.y + candidate.height
    )
    if (!measure) return

    if (event.shiftKey) {
      const startNewRound = shiftRoundRef.current
      shiftRoundRef.current = false
      onLoopMeasure(measure.index, startNewRound)
      return
    }

    shiftRoundRef.current = true
    const measureEvents = score.measures[measure.index]?.events ?? []
    let nearest: ScoreEvent | null = null
    let bestDistance = Number.POSITIVE_INFINITY
    for (const candidate of measureEvents) {
      const geometry = layout.events[candidate.id]
      if (!geometry) continue
      const distance = Math.abs(geometry.tabX - x)
      if (distance < bestDistance) {
        bestDistance = distance
        nearest = candidate
      }
    }

    const ratio = Math.max(0, Math.min(1, (x - measure.x) / measure.width))
    const time =
      nearest && bestDistance < 38
        ? nearest.startTime
        : measure.startTime + ratio * (measure.endTime - measure.startTime)
    onSeek(time)
  }

  const loopMeasures = useMemo(() => {
    if (!layout || !loopRange) return []
    return layout.measures.filter(
      (measure) =>
        measure.startTime < loopRange.end - 0.005 && measure.endTime > loopRange.start + 0.005
    )
  }, [layout, loopRange])

  const annotations = useMemo(() => {
    if (!score || !layout || score.sourceFormat !== 'guitarPro') return []
    const result: Array<{
      key: string
      kind: 'chord' | 'position'
      x: number
      y: number
      text: string
    }> = []
    let system = -1
    let lastChord: string | null = null
    let lastPosition = 0

    for (const event of score.events) {
      const geometry = layout.events[event.id]
      if (!geometry) continue

      const systemIndex = layout.measures[event.measureIndex]?.systemIndex ?? 0
      if (systemIndex !== system) {
        // Repeat the active chord and position at the start of each system.
        system = systemIndex
        lastChord = null
        lastPosition = 0
      }

      const chord = event.authoredChord
      const name = chord && chord.showName ? chord.name.trim() : ''
      if (name && name !== lastChord) {
        result.push({
          key: `chord-${event.id}`,
          kind: 'chord',
          x: geometry.x,
          y: geometry.staffTop - 30,
          text: name
        })
        lastChord = name
      }

      if (event.positionFret && event.positionFret > 1 && event.positionFret !== lastPosition) {
        result.push({
          key: `position-${event.id}`,
          kind: 'position',
          x: geometry.tabX,
          y: geometry.tabTop - 9,
          text: `${event.positionFret}fr`
        })
      }
      if (event.positionFret !== undefined) {
        lastPosition = event.positionFret
      }
    }

    return result
  }, [score, layout])

  const authoredChords = useMemo(() => {
    if (!score || score.sourceFormat !== 'guitarPro') return []
    const seen = new Set<string>()
    const chords: AuthoredChordEntry[] = []
    for (const event of score.events) {
      const chord = event.authoredChord
      if (!chord || !chord.name.trim() || chord.strings.length === 0) continue
      const key = `${chord.name}|${chord.firstFret}|${chord.strings.join(',')}|${chord.barreFrets.join(',')}`
      if (seen.has(key)) continue
      seen.add(key)
      chords.push({
        key,
        name: chord.name.trim(),
        firstFret: chord.firstFret,
        strings: chord.strings,
        barreFrets: chord.barreFrets
      })
    }
    return chords
  }, [score])

  const keyLabel = score?.key.label ?? entry?.key ?? '—'
  const bpm = score?.bpm ?? entry?.bpm
  const tuningLabel = score?.tuning
    ? score.tuning.map((midi) => midiNoteLabel(midi, score.key).replace(/-?\d+$/, '')).join(' ')
    : 'E A D G B E'
  const tuningValue = score?.capo ? `${tuningLabel} · Capo ${score.capo}` : tuningLabel

  return (
    <section className="score-paper" aria-label="Score">
      <div className="sheet-head">
        <div className="sheet-head__left">
          <span className="sheet-kicker">Fretline · study sheet</span>
          <h2>{entry?.title ?? 'Choose a piece'}</h2>
        </div>
        <div className="sheet-head__right">
          <div className="sheet-stat">
            <span className="sheet-stat__label">Tempo</span>
            <span className="sheet-stat__value">{bpm ? `♩ = ${Math.round(bpm)}` : '—'}</span>
          </div>
          <div className="sheet-stat">
            <span className="sheet-stat__label">Key</span>
            <span className="sheet-stat__value">{keyLabel}</span>
          </div>
          <div className="sheet-stat">
            <span className="sheet-stat__label">Meter</span>
            <span className="sheet-stat__value">
              {score ? `${score.timeSignature[0]}/${score.timeSignature[1]}` : '4/4'}
            </span>
          </div>
          <div className="sheet-stat sheet-stat--tuning">
            <span className="sheet-stat__label">Tuning</span>
            <span className="sheet-stat__value">{tuningValue}</span>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="sheet-loading" aria-live="polite">
          <LoaderCircle size={22} className="spin" />
          <span>Setting the page…</span>
        </div>
      ) : error ? (
        <div className="sheet-error">
          <span className="sheet-error__mark">!</span>
          <div>
            <strong>This one would not open.</strong>
            <p>{error}</p>
          </div>
        </div>
      ) : !score ? (
        <div className="sheet-empty">
          <span className="sheet-empty__glyph">𝄞</span>
          <h3>Pick a piece from the library</h3>
          <p>Staff and tablature will appear here, locked together note for note.</p>
        </div>
      ) : (
        <>
          <PositionTrigger activePosition={activePosition} onExplore={openPositions} />
          <div className="score-scroll" ref={scrollRef}>
            <div className="score-stage" ref={stageRef} onClick={handleClick}>
              <div
                className="score-canvas"
                style={{
                  width: layout ? layout.width : undefined,
                  height: layout ? layout.height : undefined,
                  zoom
                }}
              >
                <div className="notation-root" ref={notationRef} />
                {layout ? (
                  <svg
                    className="score-overlay"
                    width={layout.width}
                    height={layout.height}
                    viewBox={`0 0 ${layout.width} ${layout.height}`}
                    aria-hidden="true"
                  >
                    {activeMeasure ? (
                      <rect
                        className={`measure-glow ${listenMode ? 'measure-glow--target' : ''}`}
                        x={activeMeasure.x - 6}
                        y={activeMeasure.y + 4}
                        width={activeMeasure.width + 12}
                        height={activeMeasure.height - 8}
                        rx={7}
                      />
                    ) : null}

                    {loopMeasures.map((measure) => (
                      <g key={`loop-${measure.index}`} className="loop-mark">
                        <rect
                          x={measure.x - 5}
                          y={measure.y + 6}
                          width={measure.width + 10}
                          height={measure.height - 12}
                          rx={7}
                        />
                        <path
                          d={`M ${measure.x} ${measure.y + 16} L ${measure.x + measure.width} ${measure.y + 16}`}
                        />
                      </g>
                    ))}
                    {loopMeasures.length > 0 ? (
                      <text
                        className="loop-label"
                        x={loopMeasures[0].x + 2}
                        y={loopMeasures[0].y + 29}
                      >
                        LOOP
                      </text>
                    ) : null}

                    {layout.measures.map((measure) => (
                      <text
                        key={`measure-number-${measure.index}`}
                        className="measure-number"
                        x={measure.x + 1}
                        y={measure.y + 48}
                      >
                        {measure.sourceIndex + 1}
                      </text>
                    ))}

                    {annotations.map((annotation) => (
                      <text
                        key={annotation.key}
                        className={`score-annotation score-annotation--${annotation.kind}`}
                        x={annotation.x}
                        y={annotation.y}
                      >
                        {annotation.text}
                      </text>
                    ))}

                    {activeGeometry ? (
                      <g
                        className={
                          listenMode ? 'event-marker event-marker--target' : 'event-marker'
                        }
                      >
                        <rect
                          className="event-band"
                          x={activeGeometry.x - 23}
                          y={activeGeometry.yTop}
                          width={46}
                          height={activeGeometry.yBottom - activeGeometry.yTop}
                          rx={10}
                        />
                        {activeGeometry.staffYs.map((staffY, index) => (
                          <circle
                            key={`staff-${index}`}
                            className="note-halo"
                            cx={activeGeometry.x}
                            cy={staffY}
                            r={8.5}
                          />
                        ))}
                        {activeGeometry.tabYs.map((tabY, index) => (
                          <g key={`tab-${index}`}>
                            <rect
                              className="tab-halo"
                              x={activeGeometry.tabX - 11 * tabTextScale}
                              y={tabY - 9 * tabTextScale}
                              width={22 * tabTextScale}
                              height={15 * tabTextScale}
                              rx={4.5 * tabTextScale}
                            />
                            {listenMode ? (
                              <circle
                                className="target-pulse"
                                cx={activeGeometry.tabX}
                                cy={tabY}
                                r={12}
                              />
                            ) : null}
                          </g>
                        ))}
                        <path
                          className="playhead"
                          d={`M ${activeGeometry.x} ${activeGeometry.yTop - 9} L ${activeGeometry.x} ${activeGeometry.yBottom + 7}`}
                        />
                        <path
                          className="playhead-cap"
                          d={`M ${activeGeometry.x - 4.5} ${activeGeometry.yTop - 14} L ${activeGeometry.x + 4.5} ${activeGeometry.yTop - 14} L ${activeGeometry.x} ${activeGeometry.yTop - 8} Z`}
                        />
                        {listenMode ? (
                          <text
                            className="target-label"
                            x={activeGeometry.x}
                            y={activeGeometry.yTop - 21}
                            textAnchor="middle"
                          >
                            PLAY
                          </text>
                        ) : null}
                      </g>
                    ) : null}
                  </svg>
                ) : null}
              </div>
            </div>
          </div>
          <footer className="sheet-footer">
            <span className="sheet-footer__hint">
              <MoveRight size={12} /> Click to jump · Shift-click measures to build a loop
            </span>
            <div className="sheet-footer__right">
              {authoredChords.length > 0 ? (
                <div className="score-chords" ref={chordsRef}>
                  <button
                    type="button"
                    className={`zoom-button chords-toggle ${chordsOpen ? 'is-active' : ''}`}
                    onClick={() => {
                      setChordsOpen((open) => !open)
                      if (settingsOpen) closeSettings()
                    }}
                    title={`Chords used in this arrangement (${authoredChords.length})`}
                    aria-label={`Chords used (${authoredChords.length})`}
                    aria-haspopup="dialog"
                    aria-expanded={chordsOpen}
                  >
                    <Guitar size={12} />
                    <span className="chords-toggle__count">{authoredChords.length}</span>
                  </button>
                  {chordsOpen ? (
                    <div
                      className="settings-popover chords-popover"
                      role="dialog"
                      aria-label="Chords used in this arrangement"
                    >
                      <div className="settings-popover__head">
                        <span>Chords used · {authoredChords.length}</span>
                        <button
                          type="button"
                          className="settings-close"
                          onClick={() => setChordsOpen(false)}
                          aria-label="Close chords"
                        >
                          <X size={12} />
                        </button>
                      </div>
                      <div className="chords-grid">
                        {authoredChords.map((chord) => (
                          <figure className="chord-card" key={chord.key}>
                            <ChordDiagram
                              size="sm"
                              strings={chord.strings}
                              stringCount={score?.stringCount ?? 6}
                              baseFret={chord.firstFret}
                              barreFrets={chord.barreFrets}
                              label={chord.name}
                            />
                            <figcaption>
                              <strong>{chord.name}</strong>
                              {chord.firstFret > 1 ? <span>{chord.firstFret}fr</span> : null}
                            </figcaption>
                          </figure>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}
              <div className="zoom-control" role="group" aria-label="Score size">
                <button
                  type="button"
                  className="zoom-button"
                  onClick={() => onZoomChange(Math.max(0.6, Math.round((zoom - 0.05) * 100) / 100))}
                  title="Show more measures"
                  aria-label="Zoom out"
                  disabled={zoom <= 0.6}
                >
                  <ZoomOut size={11} />
                </button>
                <span className="zoom-value">{Math.round(zoom * 100)}%</span>
                <button
                  type="button"
                  className="zoom-button"
                  onClick={() => onZoomChange(Math.min(1.2, Math.round((zoom + 0.05) * 100) / 100))}
                  title="Show fewer, larger measures"
                  aria-label="Zoom in"
                  disabled={zoom >= 1.2}
                >
                  <ZoomIn size={11} />
                </button>
              </div>
              <div className="score-settings" ref={settingsRef}>
                <button
                  type="button"
                  className={`zoom-button settings-toggle ${settingsOpen ? 'is-active' : ''}`}
                  onClick={() => {
                    if (settingsOpen) closeSettings()
                    else {
                      setSettingsOpen(true)
                      setChordsOpen(false)
                    }
                  }}
                  title="Score text settings"
                  aria-label="Score text settings"
                  aria-expanded={settingsOpen}
                >
                  <Settings2 size={12} />
                </button>
                {settingsOpen ? (
                  <div className="settings-popover" role="dialog" aria-label="Score text settings">
                    <div className="settings-popover__head">
                      <span>Score text</span>
                      <button
                        type="button"
                        className="settings-close"
                        onClick={closeSettings}
                        aria-label="Close score text settings"
                      >
                        <X size={12} />
                      </button>
                    </div>
                    <div className="settings-row">
                      <span>Tab numbers</span>
                      <strong>{Math.round(tabDraft * 100)}%</strong>
                    </div>
                    <input
                      type="range"
                      className="settings-range"
                      min={0.8}
                      max={1.8}
                      step={0.05}
                      value={tabDraft}
                      onChange={(event) => setTabDraft(Number(event.target.value))}
                      onPointerUp={commitTabScale}
                      onKeyUp={commitTabScale}
                      onBlur={commitTabScale}
                      aria-label="Tab number size"
                    />
                    <div className="settings-presets">
                      {[0.9, 1, 1.15, 1.3, 1.5].map((value) => (
                        <button
                          key={value}
                          type="button"
                          className={Math.abs(tabDraft - value) < 0.001 ? 'is-active' : ''}
                          onClick={() => {
                            setTabDraft(value)
                            onTabTextScaleChange(value)
                          }}
                        >
                          {Math.round(value * 100)}
                        </button>
                      ))}
                    </div>
                    <p className="settings-hint">
                      Makes the fret numbers easier to read. The tab re-spaces itself.
                    </p>
                  </div>
                ) : null}
              </div>
              <span className="sheet-footer__count">
                {score.measures.length} measures · {score.noteCount} notes
              </span>
            </div>
          </footer>
          {positionsOpen ? (
            <PositionExplorer
              initialInstrument={positionInstrument}
              initialPosition={positionFilter}
              onClose={() => setPositionsOpen(false)}
            />
          ) : null}
        </>
      )}
    </section>
  )
}
