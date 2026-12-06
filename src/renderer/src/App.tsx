import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { LibraryEntry, MidiFolderInfo } from '../../shared/types'
import { GuitarAudio, type LoopRange } from './lib/audio'
import { SOUND_LABELS, type SoundName } from './lib/sample-maps'
import { DEFAULT_THEME, THEME_NAMES, type ThemeName } from './lib/theme'
import { TUNING_NAME_STYLES, type TuningNameStyle } from './lib/theory'
import { lineScore, parseScore, type KeySelection, type Score, type ScoreEvent } from './lib/score'
import { UKULELE_TUNING } from './lib/fingering'
import type { PositionInstrument } from './lib/positions'
import { findEventIndexAtOrAfter, measureIndexAt } from './lib/score-utils'
import { markPlayed } from './lib/play-history'
import { readFavorites, writeFavorites } from './lib/favorites'
import { desktop } from './lib/desktop'
import { AppHeader, type LibraryStats } from './components/AppHeader'
import { Sidebar } from './components/Sidebar'
import { ScoreView } from './components/ScoreView'
import { ListenBar } from './components/ListenBar'
import { Transport } from './components/Transport'
import { PositionExplorer } from './components/PositionExplorer'
import { UpdateBanner } from './components/UpdateBanner'
import { useUpdater } from './hooks/useUpdater'
import { LoaderCircle } from 'lucide-react'

function cleanError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  return message
    .replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/, '')
    .replace(/^Error:\s*/, '')
}

function readStoredNumber(key: string, fallback: number): number {
  const raw = window.localStorage.getItem(key)
  if (raw === null) return fallback
  const value = Number(raw)
  return Number.isFinite(value) ? value : fallback
}

function readStoredBoolean(key: string, fallback: boolean): boolean {
  const value = window.localStorage.getItem(key)
  if (value === null) return fallback
  return value === 'true'
}

function readStoredString(key: string, fallback: string): string {
  return window.localStorage.getItem(key) ?? fallback
}

type Arrangement = 'full' | 'line'

const SOUND_NAMES: SoundName[] = ['steel', 'electric', 'nylon', 'bass', 'ukulele', 'piano']

function isSoundName(value: string): value is SoundName {
  return SOUND_NAMES.includes(value as SoundName)
}

function tabModeForSound(sound: SoundName): 'guitar' | 'ukulele' {
  return sound === 'ukulele' ? 'ukulele' : 'guitar'
}

interface TrackSettings {
  targetKey: KeySelection | null
  octaveShift: number
}

function trackSettingsStorageKey(id: string): string {
  return `fretline:v1:track-settings:${id}`
}

function readTrackSettings(id: string): TrackSettings | null {
  try {
    const raw = window.localStorage.getItem(trackSettingsStorageKey(id))
    if (!raw) return null
    const parsed = JSON.parse(raw) as TrackSettings
    const targetKey = parsed.targetKey
    const validTarget =
      targetKey &&
      typeof targetKey.key === 'string' &&
      (targetKey.scale === 'major' || targetKey.scale === 'minor')
        ? { key: targetKey.key, scale: targetKey.scale }
        : null
    const octaveShift = Number(parsed.octaveShift)
    return {
      targetKey: validTarget,
      octaveShift: Number.isFinite(octaveShift)
        ? Math.max(-4, Math.min(0, Math.round(octaveShift)))
        : 0
    }
  } catch {
    return null
  }
}

function writeTrackSettings(id: string, settings: TrackSettings): void {
  window.localStorage.setItem(trackSettingsStorageKey(id), JSON.stringify(settings))
}

function clearTrackSettings(id: string): void {
  window.localStorage.removeItem(trackSettingsStorageKey(id))
}

export default function App(): React.JSX.Element {
  const [audio] = useState(() => new GuitarAudio())
  const updater = useUpdater()
  const [entries, setEntries] = useState<LibraryEntry[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [score, setScore] = useState<Score | null>(null)
  const [loadingLibrary, setLoadingLibrary] = useState(true)
  const [loadingScore, setLoadingScore] = useState(false)
  const [importing, setImporting] = useState(false)
  const [folderInfo, setFolderInfo] = useState<MidiFolderInfo | null>(null)
  const [syncingFolder, setSyncingFolder] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)

  const [isPlaying, setIsPlaying] = useState(false)
  const [playhead, setPlayhead] = useState(0)
  const [speed, setSpeed] = useState(() =>
    Math.min(1.5, Math.max(0.5, readStoredNumber('fretline:v2:speed', 1)))
  )
  const [volume, setVolume] = useState(() =>
    Math.min(1, Math.max(0, readStoredNumber('fretline:v2:volume', 0.8)))
  )
  const [metronome, setMetronome] = useState(() =>
    readStoredBoolean('fretline:v2:metronome', false)
  )
  const [instrument, setInstrument] = useState<SoundName>(() => {
    const chosen = readStoredBoolean('fretline:v4:instrument-chosen', false)
    const stored = readStoredString('fretline:v4:instrument', 'steel')
    if (stored === 'guitar') return 'steel'
    return chosen && isSoundName(stored) ? stored : 'steel'
  })
  const [audioPreparing, setAudioPreparing] = useState(false)
  const [arrangement, setArrangement] = useState<Arrangement>(() => {
    const chosen = readStoredBoolean('fretline:v4:arrangement-chosen', false)
    const stored = readStoredString('fretline:v4:arrangement', 'full')
    return chosen && stored === 'line' ? 'line' : 'full'
  })
  const [targetKey, setTargetKey] = useState<KeySelection | null>(null)
  const [sourceKeyLabel, setSourceKeyLabel] = useState('Original key')
  const [loopEnabled, setLoopEnabled] = useState(false)
  const [loopRange, setLoopRange] = useState<LoopRange | null>(null)
  const [loopSelection, setLoopSelection] = useState<number[]>([])
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [positionsOpen, setPositionsOpen] = useState(false)
  const [positionFilter, setPositionFilter] = useState<number | null>(null)
  const [favorites, setFavorites] = useState<Set<string>>(readFavorites)
  const [zoom, setZoom] = useState(() =>
    Math.min(1.2, Math.max(0.7, readStoredNumber('fretline:v1:score-zoom', 0.85)))
  )
  const [tabTextScale, setTabTextScale] = useState(() =>
    Math.min(1.8, Math.max(0.8, readStoredNumber('fretline:v1:tab-text-scale', 1.15)))
  )
  const [theme, setTheme] = useState<ThemeName>(() => {
    const stored = readStoredString('fretline:v1:theme', DEFAULT_THEME)
    return THEME_NAMES.includes(stored as ThemeName) ? (stored as ThemeName) : DEFAULT_THEME
  })
  const [tuningNames, setTuningNames] = useState<TuningNameStyle>(() => {
    const stored = readStoredString('fretline:v1:tuning-names', 'auto')
    return TUNING_NAME_STYLES.includes(stored as TuningNameStyle)
      ? (stored as TuningNameStyle)
      : 'auto'
  })

  const [listenMode, setListenMode] = useState(false)
  const [tunerOpen, setTunerOpen] = useState(false)
  const [practiceIndex, setPracticeIndex] = useState(0)
  const [practiceLoop, setPracticeLoop] = useState(true)
  const [practiceComplete, setPracticeComplete] = useState(false)

  const loadTokenRef = useRef(0)
  const toastTimerRef = useRef<number | null>(null)

  const currentTrackRef = useRef<{ bytes: Uint8Array; entry: LibraryEntry } | null>(null)
  const fullScoreRef = useRef<Score | null>(null)
  const arrangementChosenRef = useRef(readStoredBoolean('fretline:v4:arrangement-chosen', false))

  const selectedEntry = useMemo(
    () => entries.find((entry) => entry.id === selectedId) ?? null,
    [entries, selectedId]
  )

  const libraryStats = useMemo<LibraryStats>(() => {
    const stats: LibraryStats = {
      total: entries.length,
      demos: 0,
      folderTracks: 0,
      imported: 0,
      midi: 0,
      guitarPro: 0,
      favorites: 0,
      notes: 0
    }
    for (const entry of entries) {
      if (entry.kind === 'demo') stats.demos += 1
      else if (entry.autoSynced) stats.folderTracks += 1
      else stats.imported += 1
      if (entry.format === 'guitarPro') stats.guitarPro += 1
      else stats.midi += 1
      if (favorites.has(entry.id)) stats.favorites += 1
      stats.notes += entry.noteCount ?? 0
    }
    return stats
  }, [entries, favorites])

  const activePosition = useMemo(() => {
    if (!score) return 0
    let current: ScoreEvent | null = null
    for (const event of score.events) {
      if (event.startTime <= playhead + 0.025) current = event
      else break
    }
    if (!current) return 0
    if (current.positionFret !== undefined) return current.positionFret
    const fretted = current.positions.map((position) => position.fret).filter((fret) => fret > 0)
    if (fretted.length === 0) return 0
    const lowest = Math.min(...fretted)
    return lowest > 2 ? lowest : 0
  }, [score, playhead])

  const positionInstrument = useMemo<PositionInstrument>(() => {
    if (score?.tuning?.length === 4 && score.tuning[0] === UKULELE_TUNING[0]) return 'ukulele'
    return 'guitar'
  }, [score])

  const openPositions = useCallback(() => {
    setLibraryOpen(false)
    setSettingsOpen(false)
    setPositionFilter(null)
    setPositionsOpen(true)
  }, [])

  const showToast = useCallback((message: string) => {
    setToast(message)
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3600)
  }, [])

  const toggleFavorite = useCallback((entry: LibraryEntry) => {
    setFavorites((previous) => {
      const next = new Set(previous)
      if (next.has(entry.id)) next.delete(entry.id)
      else next.add(entry.id)
      writeFavorites(next)
      return next
    })
  }, [])

  const loadEntry = useCallback(
    async (entry: LibraryEntry) => {
      const token = ++loadTokenRef.current
      setSelectedId(entry.id)
      setLoadingScore(true)
      setError(null)
      setListenMode(false)
      setTunerOpen(false)
      setPracticeComplete(false)
      setPracticeIndex(0)
      setLoopEnabled(false)
      setLoopRange(null)
      setLoopSelection([])
      setPlayhead(0)
      setIsPlaying(false)
      audio.pause()
      audio.setLoop(null)

      try {
        const bytes = await desktop.library.read(entry.id)
        if (loadTokenRef.current !== token) return
        currentTrackRef.current = { bytes, entry }
        const baseScore = parseScore(bytes, {
          title: entry.title,
          fileName: entry.fileName,
          keyLabel: entry.key,
          tabMode: tabModeForSound(instrument)
        })
        const saved = readTrackSettings(entry.id)
        const savedTargetKey = saved?.targetKey ?? null
        const savedOctaveShift = saved?.octaveShift ?? 0
        let parsed = baseScore
        if (savedTargetKey || savedOctaveShift !== 0) {
          try {
            parsed = parseScore(bytes, {
              title: entry.title,
              fileName: entry.fileName,
              keyLabel: entry.key,
              targetKey: savedTargetKey ?? undefined,
              octaveShift: savedOctaveShift,
              tabMode: tabModeForSound(instrument)
            })
          } catch {
            parsed = baseScore
          }
        }
        if (loadTokenRef.current !== token) return
        setTargetKey(savedTargetKey)
        setSourceKeyLabel(baseScore.key.label)
        const mode: Arrangement = arrangementChosenRef.current ? arrangement : 'full'
        setArrangement(mode)

        const initialScore = mode === 'line' ? lineScore(parsed) : parsed

        fullScoreRef.current = parsed
        setScore(initialScore)
        audio.load(initialScore)
        audio.setSpeed(speed)
        audio.setVolume(volume)
        audio.setMetronome(metronome)
        setPlayhead(0)
        setPracticeIndex(0)
      } catch (loadError) {
        if (loadTokenRef.current !== token) return
        setScore(null)
        setError(cleanError(loadError))
      } finally {
        if (loadTokenRef.current === token) setLoadingScore(false)
      }
    },
    [arrangement, audio, instrument, metronome, speed, volume]
  )

  const refreshLibrary = useCallback(async (): Promise<LibraryEntry[]> => {
    const list = await desktop.library.list()
    setEntries(list)
    return list
  }, [])

  useEffect(() => {
    let cancelled = false
    const boot = async (): Promise<void> => {
      try {
        if (!desktop) throw new Error('Fretline must be opened through its desktop shell.')

        let list: LibraryEntry[] = []
        try {
          // Scan the auto-detected music folder before showing the library.
          const result = await desktop.library.rescan()
          if (cancelled) return
          list = result.entries
          setEntries(result.entries)
          setFolderInfo(result.folder)
        } catch (syncError) {
          console.warn('Library folder scan failed, falling back to the saved library.', syncError)
          const [fallbackList, fallbackFolder] = await Promise.all([
            desktop.library.list(),
            desktop.library.folder().catch(() => null)
          ])
          if (cancelled) return
          list = fallbackList
          setEntries(fallbackList)
          setFolderInfo(fallbackFolder)
        }

        setLoadingLibrary(false)
        // Prefer the newest track from the user's folder; otherwise use the first study.
        const newestFolderTrack = [...list]
          .filter((entry) => entry.autoSynced)
          .sort(
            (a, b) => (b.fileMtimeMs ?? b.importedAt ?? 0) - (a.fileMtimeMs ?? a.importedAt ?? 0)
          )[0]
        const preferred = newestFolderTrack ?? list[0]
        if (preferred) await loadEntry(preferred)
      } catch (bootError) {
        if (cancelled) return
        setError(cleanError(bootError))
        setLoadingLibrary(false)
      }
    }
    void boot()
    return () => {
      cancelled = true
    }
    // The library is intentionally bootstrapped once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    audio.setSpeed(speed)
    window.localStorage.setItem('fretline:v2:speed', String(speed))
  }, [audio, speed])

  useEffect(() => {
    audio.setVolume(volume)
    window.localStorage.setItem('fretline:v2:volume', String(volume))
  }, [audio, volume])

  useEffect(() => {
    audio.setMetronome(metronome)
    window.localStorage.setItem('fretline:v2:metronome', String(metronome))
  }, [audio, metronome])

  useEffect(() => {
    audio.setInstrument(instrument)
    window.localStorage.setItem('fretline:v4:instrument', instrument)
  }, [audio, instrument])

  useEffect(() => {
    window.localStorage.setItem('fretline:v4:arrangement', arrangement)
  }, [arrangement])

  useEffect(() => {
    window.localStorage.setItem('fretline:v1:score-zoom', String(zoom))
  }, [zoom])

  useEffect(() => {
    window.localStorage.setItem('fretline:v1:tab-text-scale', String(tabTextScale))
  }, [tabTextScale])

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    window.localStorage.setItem('fretline:v1:theme', theme)
  }, [theme])

  useEffect(() => {
    window.localStorage.setItem('fretline:v1:tuning-names', tuningNames)
  }, [tuningNames])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
      audio.dispose()
    }
  }, [audio])

  useEffect(() => {
    if (isPlaying || audioPreparing) return
    const timer = window.setTimeout(() => {
      void audio.suspend().catch(() => undefined)
    }, 1500)
    return () => window.clearTimeout(timer)
  }, [audio, audioPreparing, isPlaying])

  useEffect(() => {
    if (!isPlaying) return
    let frame = 0
    let lastPaint = 0
    const tick = (timestamp: number): void => {
      const position = audio.getPosition()
      if (timestamp - lastPaint > 28) {
        setPlayhead(position)
        lastPaint = timestamp
      }
      if (!loopEnabled && score && position >= score.duration - 0.03) {
        audio.pause()
        audio.seek(score.duration)
        setPlayhead(score.duration)
        setIsPlaying(false)
        return
      }
      frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [audio, isPlaying, loopEnabled, score])

  useEffect(() => {
    if (!listenMode || !score) return
    const target = score.events[practiceIndex]
    if (!target) return
    setPlayhead(target.startTime)
    audio.seek(target.startTime)
  }, [audio, listenMode, practiceIndex, score])

  const togglePlay = useCallback(async (): Promise<void> => {
    if (!score) return
    if (isPlaying) {
      audio.pause()
      setIsPlaying(false)
      return
    }
    if (listenMode) {
      setListenMode(false)
      setPracticeComplete(false)
    }
    setTunerOpen(false)
    if (selectedEntry) markPlayed(selectedEntry.id)
    try {
      setAudioPreparing(true)
      await audio.play()
      const samples = audio.getSampleStatus()
      if (samples.status !== 'ready') {
        showToast('Instrument samples could not load. Using the synth fallback.')
      }
      setIsPlaying(true)
    } catch (playError) {
      showToast(cleanError(playError))
    } finally {
      setAudioPreparing(false)
    }
  }, [audio, isPlaying, listenMode, score, selectedEntry, showToast])

  const handleSeek = useCallback(
    (seconds: number) => {
      if (!score) return
      let target = Math.max(0, Math.min(score.duration, seconds))
      if (loopEnabled && loopRange) {
        target = Math.max(loopRange.start, Math.min(loopRange.end - 0.01, target))
      }
      const position = audio.seek(target)
      setPlayhead(position)
      if (listenMode) {
        setPracticeIndex(findEventIndexAtOrAfter(score, position))
        setPracticeComplete(false)
      }
    },
    [audio, listenMode, loopEnabled, loopRange, score]
  )

  const disableLoop = useCallback(() => {
    setLoopEnabled(false)
    setLoopRange(null)
    setLoopSelection([])
    audio.setLoop(null)
  }, [audio])

  const applyLoopSelection = useCallback(
    (measureIndices: number[], seekMeasureIndex?: number) => {
      if (!score) return
      const valid = Array.from(new Set(measureIndices))
        .filter((index) => Boolean(score.measures[index]))
        .sort((a, b) => a - b)
      if (valid.length === 0) {
        disableLoop()
        return
      }

      const first = score.measures[valid[0]]
      const last = score.measures[valid[valid.length - 1]]
      const range = { start: first.startTime, end: last.endTime }

      setLoopSelection(valid)
      setLoopRange(range)
      setLoopEnabled(true)
      audio.setLoop(range)

      const seekTarget = seekMeasureIndex !== undefined ? score.measures[seekMeasureIndex] : null
      if (seekTarget) {
        const position = audio.seek(seekTarget.startTime)
        setPlayhead(position)
      }

      const practiceMeasure = seekTarget ?? score.measures[measureIndexAt(score, playhead)]
      const firstEvent = practiceMeasure?.events[0]
      if (listenMode && firstEvent) {
        setPracticeIndex(firstEvent.index)
        setPracticeComplete(false)
      }
    },
    [audio, disableLoop, listenMode, playhead, score]
  )

  const enableLoopForMeasure = useCallback(
    (measureIndex: number, seekToMeasure = false) => {
      if (!score) return
      const measure = score.measures[measureIndex]
      if (!measure) return
      applyLoopSelection([measureIndex], seekToMeasure ? measureIndex : undefined)
    },
    [applyLoopSelection, score]
  )

  const toggleLoopMeasure = useCallback(
    (measureIndex: number, startNewRound = false) => {
      if (!score) return
      const measure = score.measures[measureIndex]
      if (!measure) return
      const base = startNewRound ? [] : loopSelection
      const alreadySelected = base.includes(measureIndex)
      const next = alreadySelected
        ? base.filter((index) => index !== measureIndex)
        : [...base, measureIndex]
      applyLoopSelection(next, startNewRound || !alreadySelected ? measureIndex : undefined)
    },
    [applyLoopSelection, loopSelection, score]
  )

  const toggleLoop = useCallback(() => {
    if (!score) return
    if (loopEnabled) {
      disableLoop()
      return
    }
    enableLoopForMeasure(measureIndexAt(score, playhead))
  }, [disableLoop, enableLoopForMeasure, loopEnabled, playhead, score])

  const setListening = useCallback(
    (enabled: boolean) => {
      if (!score) return
      if (!enabled) {
        setListenMode(false)
        setPracticeComplete(false)
        return
      }
      setTunerOpen(false)
      if (isPlaying) {
        audio.pause()
        setIsPlaying(false)
      }
      const index = findEventIndexAtOrAfter(score, playhead)
      const target = score.events[index]
      setPracticeIndex(index)
      setPracticeComplete(false)
      if (target) {
        setPlayhead(target.startTime)
        audio.seek(target.startTime)
      }
      setListenMode(true)
    },
    [audio, isPlaying, playhead, score]
  )

  const advancePractice = useCallback(() => {
    if (!score || score.events.length === 0) return
    const nextIndex = practiceIndex + 1
    if (nextIndex < score.events.length) {
      setPracticeIndex(nextIndex)
      setPracticeComplete(false)
    } else if (practiceLoop) {
      setPracticeIndex(0)
      setPlayhead(score.events[0].startTime)
      setPracticeComplete(false)
    } else {
      setPracticeComplete(true)
    }
  }, [practiceIndex, practiceLoop, score])

  const restartPractice = useCallback(() => {
    if (!score || score.events.length === 0) return
    setPracticeIndex(0)
    setPlayhead(score.events[0].startTime)
    setPracticeComplete(false)
  }, [score])

  const previewEvent = useCallback(
    (event: ScoreEvent) => {
      void audio
        .unlock()
        .then(() => audio.playEvent(event, 0.85))
        .catch((previewError) => showToast(cleanError(previewError)))
    },
    [audio, showToast]
  )

  const applyDisplayedScore = useCallback(
    (next: Score) => {
      audio.pause()
      audio.setLoop(null)
      audio.stop()
      setIsPlaying(false)
      setListenMode(false)
      setPracticeComplete(false)
      setLoopEnabled(false)
      setLoopRange(null)
      setLoopSelection([])
      setPracticeIndex(0)
      setPlayhead(0)
      setScore(next)
      audio.load(next)
      audio.setSpeed(speed)
      audio.setVolume(volume)
      audio.setMetronome(metronome)
    },
    [audio, metronome, speed, volume]
  )

  const changeInstrument = useCallback(
    (next: SoundName) => {
      const previous = instrument
      window.localStorage.setItem('fretline:v4:instrument-chosen', 'true')
      setInstrument(next)

      const current = currentTrackRef.current
      if (!current) return

      const previousMode = tabModeForSound(previous)
      const nextMode = tabModeForSound(next)
      if (previousMode === nextMode) {
        showToast(`${SOUND_LABELS[next]} sound.`)
        return
      }

      try {
        const parsed = parseScore(current.bytes, {
          title: current.entry.title,
          fileName: current.entry.fileName,
          keyLabel: current.entry.key,
          octaveShift: score?.octaveShift ?? 0,
          targetKey: targetKey ?? undefined,
          tabMode: nextMode
        })
        fullScoreRef.current = parsed
        const displayed = arrangement === 'line' ? lineScore(parsed) : parsed
        applyDisplayedScore(displayed)
        showToast(
          nextMode === 'ukulele' ? 'Ukulele tab · 4 strings · G C E A.' : 'Guitar tab · 6 strings.'
        )
      } catch (soundError) {
        showToast(cleanError(soundError))
      }
    },
    [applyDisplayedScore, arrangement, instrument, score, showToast, targetKey]
  )

  const changeOctaveShift = useCallback(
    (next: number) => {
      if (!score) return
      const current = currentTrackRef.current
      if (!current) return
      const clamped = Math.max(-4, Math.min(0, Math.round(next)))
      if (clamped === score.octaveShift) return

      const parsed = parseScore(current.bytes, {
        title: current.entry.title,
        fileName: current.entry.fileName,
        keyLabel: current.entry.key,
        octaveShift: clamped,
        targetKey: targetKey ?? undefined,
        tabMode: tabModeForSound(instrument)
      })
      writeTrackSettings(current.entry.id, { targetKey, octaveShift: clamped })
      fullScoreRef.current = parsed
      const displayed = arrangement === 'line' ? lineScore(parsed) : parsed
      applyDisplayedScore(displayed)
      showToast(`Octave ${clamped > 0 ? '+' : ''}${clamped} · saved for this piece`)
    },
    [applyDisplayedScore, arrangement, instrument, score, showToast, targetKey]
  )

  const toggleArrangement = useCallback(() => {
    const next: Arrangement = arrangement === 'line' ? 'full' : 'line'
    arrangementChosenRef.current = true
    window.localStorage.setItem('fretline:v4:arrangement-chosen', 'true')
    setArrangement(next)

    const base = fullScoreRef.current
    if (!base) return
    const displayed = next === 'line' ? lineScore(base) : base
    applyDisplayedScore(displayed)
    showToast(next === 'line' ? 'Single-note guitar line.' : 'Full arrangement.')
  }, [applyDisplayedScore, arrangement, showToast])

  const chooseKey = useCallback(
    (value: string) => {
      const current = currentTrackRef.current
      if (!current) return
      const selection: KeySelection | null =
        value === 'original'
          ? null
          : (() => {
              const [key, scale] = value.split('|')
              return { key, scale: scale === 'minor' ? 'minor' : 'major' } as KeySelection
            })()
      const parsed = parseScore(current.bytes, {
        title: current.entry.title,
        fileName: current.entry.fileName,
        keyLabel: current.entry.key,
        octaveShift: score?.octaveShift ?? 0,
        targetKey: selection ?? undefined,
        tabMode: tabModeForSound(instrument)
      })
      writeTrackSettings(current.entry.id, {
        targetKey: selection,
        octaveShift: score?.octaveShift ?? 0
      })
      fullScoreRef.current = parsed
      const displayed = arrangement === 'line' ? lineScore(parsed) : parsed
      applyDisplayedScore(displayed)
      setTargetKey(selection)
      showToast(
        selection ? `Playing in ${selection.key} ${selection.scale}.` : 'Original key restored.'
      )
    },
    [applyDisplayedScore, arrangement, instrument, score, showToast]
  )

  const resetTrackSettings = useCallback(() => {
    const current = currentTrackRef.current
    if (!current) return
    clearTrackSettings(current.entry.id)
    const parsed = parseScore(current.bytes, {
      title: current.entry.title,
      fileName: current.entry.fileName,
      keyLabel: current.entry.key,
      tabMode: tabModeForSound(instrument)
    })
    fullScoreRef.current = parsed
    const displayed = arrangement === 'line' ? lineScore(parsed) : parsed
    applyDisplayedScore(displayed)
    setTargetKey(null)
    setSourceKeyLabel(parsed.key.label)
    showToast('Key and octave reset to the original.')
  }, [applyDisplayedScore, arrangement, instrument, showToast])

  const seekMeasure = useCallback(
    (direction: number) => {
      if (!score) return
      const current = measureIndexAt(score, playhead)
      const next = Math.max(0, Math.min(score.measures.length - 1, current + direction))
      handleSeek(score.measures[next].startTime)
    },
    [handleSeek, playhead, score]
  )

  useEffect(() => {
    const handleKey = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement
      const textEntry =
        target.isContentEditable ||
        target.tagName === 'TEXTAREA' ||
        (target instanceof HTMLInputElement &&
          !['range', 'checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'color'].includes(
            target.type
          ))
      if ((event.metaKey || event.ctrlKey) && event.key === ',') {
        event.preventDefault()
        setLibraryOpen(false)
        setSettingsOpen((value) => !value)
        return
      }
      if (textEntry) return
      if (event.code === 'Space' && !event.repeat) {
        event.preventDefault()
        void togglePlay()
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        seekMeasure(-1)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        seekMeasure(1)
      } else if (event.key.toLowerCase() === 'l') {
        toggleLoop()
      } else if (event.key.toLowerCase() === 'm') {
        setMetronome((value) => !value)
      } else if (event.key.toLowerCase() === 'f') {
        if (!event.repeat) setListening(!listenMode)
      } else if (event.key === '/') {
        event.preventDefault()
        setSettingsOpen(false)
        setLibraryOpen(true)
      } else if (event.key === 'Escape' && listenMode) {
        setListening(false)
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [listenMode, seekMeasure, setListening, toggleLoop, togglePlay])

  useEffect(() => {
    if (!libraryOpen) return
    const handleEscape = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setLibraryOpen(false)
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [libraryOpen])

  useEffect(() => {
    if (!settingsOpen) return
    const handleEscape = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setSettingsOpen(false)
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [settingsOpen])

  const importMidi = useCallback(async () => {
    setImporting(true)
    try {
      const entry = await desktop.library.importDialog()
      if (!entry) return
      markPlayed(entry.id)
      await refreshLibrary()
      await loadEntry(entry)
      showToast(`Added “${entry.title}” to your library.`)
    } catch (importError) {
      showToast(cleanError(importError))
    } finally {
      setImporting(false)
    }
  }, [loadEntry, refreshLibrary, showToast])

  const removeEntry = useCallback(
    async (entry: LibraryEntry) => {
      if (!window.confirm(`Remove “${entry.title}” from your library?`)) return
      try {
        await desktop.library.remove(entry.id)
        const list = await refreshLibrary()
        if (selectedId === entry.id) {
          if (list.length > 0) await loadEntry(list[0])
          else {
            setSelectedId(null)
            setScore(null)
            audio.unload()
          }
        }
        showToast(`Removed “${entry.title}”.`)
      } catch (removeError) {
        showToast(cleanError(removeError))
      }
    },
    [audio, loadEntry, refreshLibrary, selectedId, showToast]
  )

  const rescanFolder = useCallback(async () => {
    setSyncingFolder(true)
    try {
      const result = await desktop.library.rescan()
      setEntries(result.entries)
      setFolderInfo(result.folder)
      if (!result.entries.some((entry) => entry.id === selectedId)) {
        const next = result.entries.find((entry) => entry.autoSynced) ?? result.entries[0]
        if (next) await loadEntry(next)
      }
      showToast(
        result.folder.count === 0
          ? `No music files found in ${result.folder.name}.`
          : `Found ${result.folder.count} track${result.folder.count === 1 ? '' : 's'} in ${result.folder.name}.`
      )
    } catch (syncError) {
      showToast(cleanError(syncError))
    } finally {
      setSyncingFolder(false)
    }
  }, [loadEntry, selectedId, showToast])

  const chooseFolder = useCallback(async () => {
    setSyncingFolder(true)
    try {
      const result = await desktop.library.chooseFolder()
      if (!result) return
      setEntries(result.entries)
      setFolderInfo(result.folder)
      const next = result.entries.find((entry) => entry.autoSynced) ?? result.entries[0]
      if (next) await loadEntry(next)
      showToast(
        result.folder.count === 0
          ? `Using ${result.folder.name}. Drop MIDI or Guitar Pro files into it to add tracks.`
          : `Using ${result.folder.name} · ${result.folder.count} track${result.folder.count === 1 ? '' : 's'}.`
      )
    } catch (syncError) {
      showToast(cleanError(syncError))
    } finally {
      setSyncingFolder(false)
    }
  }, [loadEntry, showToast])

  const openFolder = useCallback(() => {
    void desktop.library.openFolder().catch((openError) => showToast(cleanError(openError)))
  }, [showToast])

  const importDroppedPaths = useCallback(
    async (paths: string[]) => {
      const valid = paths.filter((path) => /\.(mid|midi|gp|gpx|gp3|gp4|gp5)$/i.test(path))
      if (valid.length === 0) {
        showToast('Drop a MIDI or Guitar Pro file to add it.')
        return
      }

      setImporting(true)
      let added = 0
      let lastEntry: LibraryEntry | null = null
      for (const path of valid) {
        try {
          const entry = await desktop.library.importPath(path)
          lastEntry = entry
          markPlayed(entry.id)
          added++
        } catch (dropError) {
          showToast(cleanError(dropError))
        }
      }
      await refreshLibrary()
      if (lastEntry) await loadEntry(lastEntry)
      setImporting(false)
      if (added > 0) {
        showToast(
          added === 1 ? 'Track added to your library.' : `${added} tracks added to your library.`
        )
      }
    },
    [loadEntry, refreshLibrary, showToast]
  )

  useEffect(() => {
    let disposed = false
    let unlisten: (() => void) | undefined
    void desktop
      .onFileDrop({
        onEnter: () => setIsDragging(true),
        onLeave: () => setIsDragging(false),
        onDrop: (paths) => {
          setIsDragging(false)
          void importDroppedPaths(paths)
        }
      })
      .then((stop) => {
        if (disposed) stop()
        else unlisten = stop
      })
    return () => {
      disposed = true
      unlisten?.()
    }
  }, [importDroppedPaths])

  if (loadingLibrary) {
    return (
      <div className="boot-screen">
        <div className="boot-mark">
          <span className="boot-string" />
          <span className="boot-string" />
          <span className="boot-string" />
          <span className="boot-string" />
          <span className="boot-string" />
          <span className="boot-string" />
        </div>
        <div className="boot-copy">
          <span className="brand-name">Fretline</span>
          <span>Opening the practice room</span>
        </div>
        <LoaderCircle size={18} className="spin boot-spinner" />
      </div>
    )
  }

  return (
    <div className={`app-shell ${isDragging ? 'is-dragging' : ''}`}>
      <main className="workspace">
        <AppHeader
          entry={selectedEntry}
          liked={selectedEntry ? favorites.has(selectedEntry.id) : false}
          onToggleFavorite={() => {
            if (selectedEntry) toggleFavorite(selectedEntry)
          }}
          score={score}
          isPlaying={isPlaying}
          listenMode={listenMode}
          activePosition={activePosition}
          onOpenPositions={openPositions}
          instrument={instrument}
          theme={theme}
          tuningNames={tuningNames}
          arrangement={arrangement}
          keyValue={targetKey ? `${targetKey.key}|${targetKey.scale}` : 'original'}
          sourceKeyLabel={sourceKeyLabel}
          settingsDirty={Boolean(score && (score.octaveShift !== 0 || targetKey))}
          settingsOpen={settingsOpen}
          folderInfo={folderInfo}
          syncingFolder={syncingFolder}
          libraryStats={libraryStats}
          updater={updater}
          onKeyChange={chooseKey}
          onInstrumentChange={changeInstrument}
          onThemeChange={setTheme}
          onTuningNamesChange={setTuningNames}
          onToggleArrangement={toggleArrangement}
          onOctaveChange={changeOctaveShift}
          onResetSettings={resetTrackSettings}
          onOpenLibrary={() => {
            setSettingsOpen(false)
            setLibraryOpen(true)
          }}
          onToggleSettings={() => {
            setLibraryOpen(false)
            setSettingsOpen((value) => !value)
          }}
          onCloseSettings={() => setSettingsOpen(false)}
          onChooseFolder={() => void chooseFolder()}
          onRescanFolders={() => void rescanFolder()}
          onOpenFolder={openFolder}
        />

        <div className="workspace-body">
          <div className="score-column">
            <ScoreView
              entry={selectedEntry}
              score={score}
              loading={loadingScore}
              error={error}
              isPlaying={isPlaying}
              playhead={playhead}
              listenMode={listenMode}
              practiceIndex={practiceIndex}
              loopRange={loopRange}
              zoom={zoom}
              tabTextScale={tabTextScale}
              tuningNames={tuningNames}
              onZoomChange={setZoom}
              onTabTextScaleChange={setTabTextScale}
              onSeek={handleSeek}
              onLoopMeasure={toggleLoopMeasure}
            />
          </div>
        </div>

        {listenMode ? (
          <ListenBar
            enabled={listenMode}
            score={score}
            target={score?.events[practiceIndex] ?? null}
            practiceIndex={practiceIndex}
            practiceLoop={practiceLoop}
            complete={practiceComplete}
            onToggle={setListening}
            onToggleLoop={() => setPracticeLoop((value) => !value)}
            onAdvance={advancePractice}
            onRestart={restartPractice}
            onPreview={previewEvent}
          />
        ) : null}

        <Transport
          score={score}
          isPlaying={isPlaying}
          preparing={audioPreparing}
          playhead={playhead}
          speed={speed}
          volume={volume}
          metronome={metronome}
          loopEnabled={loopEnabled}
          loopRange={loopRange}
          listenMode={listenMode}
          tunerOpen={tunerOpen}
          onTogglePlay={() => void togglePlay()}
          onStop={() => {
            audio.stop()
            setIsPlaying(false)
            setPlayhead(loopRange ? loopRange.start : 0)
          }}
          onSeek={handleSeek}
          onSpeedChange={setSpeed}
          onVolumeChange={setVolume}
          onToggleMetronome={() => setMetronome((value) => !value)}
          onToggleLoop={toggleLoop}
          onToggleListen={() => setListening(!listenMode)}
          onToggleTuner={() => {
            const next = !tunerOpen
            setTunerOpen(next)
            if (!next) return
            if (listenMode) setListening(false)
            if (isPlaying) {
              audio.pause()
              setIsPlaying(false)
            }
          }}
        />
      </main>

      {libraryOpen ? (
        <div
          className="library-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setLibraryOpen(false)
          }}
        >
          <div
            className="library-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Music library"
          >
            <Sidebar
              entries={entries}
              selectedId={selectedId}
              favorites={favorites}
              onToggleFavorite={toggleFavorite}
              isPlaying={isPlaying}
              importing={importing}
              syncingFolder={syncingFolder}
              folderInfo={folderInfo}
              onSelect={(entry) => {
                setLibraryOpen(false)
                markPlayed(entry.id)
                void loadEntry(entry)
              }}
              onImport={() => void importMidi()}
              onRemove={(entry) => void removeEntry(entry)}
              onRescanFolders={() => void rescanFolder()}
              onChooseFolder={() => void chooseFolder()}
              onOpenFolder={openFolder}
              onClose={() => setLibraryOpen(false)}
            />
          </div>
        </div>
      ) : null}

      {isDragging ? (
        <div className="drop-veil">
          <div className="drop-card">
            <span className="drop-card__icon">MIDI · GP</span>
            <strong>Drop it on the music stand</strong>
            <span>.mid · .gp · .gpx — Fretline will build the tab</span>
          </div>
        </div>
      ) : null}

      <UpdateBanner updater={updater} />

      {positionsOpen ? (
        <PositionExplorer
          initialInstrument={positionInstrument}
          initialPosition={positionFilter}
          onClose={() => setPositionsOpen(false)}
        />
      ) : null}

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  )
}
