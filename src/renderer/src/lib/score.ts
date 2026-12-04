import { Midi } from '@tonejs/midi'
import {
  importer as alphaTabImporter,
  Settings as AlphaTabSettings
} from '@coderline/alphatab'
import {
  assignFingering,
  formatChordShape,
  GUITAR_TUNING,
  UKULELE_TUNING,
  type TabPosition
} from './fingering'
import { identifyChord, makeKeyInfo, spellPitch, type ChordInfo, type KeyInfo } from './theory'

/** A chord voicing authored in a Guitar Pro file. */
export interface AuthoredChordVoicing {
  name: string
  /** First fret shown on the authored chord diagram. */
  firstFret: number
  /** Fret per string, highest string first. -1 means the string is muted. */
  strings: number[]
  /** Frets where a barre is held. */
  barreFrets: number[]
  /** Whether the file asks for the chord name to be shown. */
  showName: boolean
}

export interface ScoreEvent {
  id: string
  index: number
  /** Stable index in the full, untrimmed piece. */
  sourceIndex: number
  startTick: number
  durationTicks: number
  startTime: number
  endTime: number
  duration: number
  midiNotes: number[]
  positions: TabPosition[]
  noteNames: string[]
  chord: ChordInfo | null
  chordShape: string
  /** Authored Guitar Pro chord voicing active at this event, when one exists. */
  authoredChord?: AuthoredChordVoicing | null
  /** Fret position of the authored voicing (0 when the chord is in open position). */
  positionFret?: number
  measureIndex: number
  measureOffsetTicks: number
  velocity: number
  dropped: number[]
}

export interface ScoreMeasure {
  index: number
  /** Original measure number in the full piece, 0-based. */
  sourceIndex: number
  startTick: number
  endTick: number
  startTime: number
  endTime: number
  events: ScoreEvent[]
  timeSignature: [number, number]
  beats: number
  showTimeSignature: boolean
}

export interface Score {
  title: string
  bpm: number
  ppq: number
  grid: number
  timeSignature: [number, number]
  key: KeyInfo
  measures: ScoreMeasure[]
  events: ScoreEvent[]
  duration: number
  noteCount: number
  trackCount: number
  lowestMidi: number
  highestMidi: number
  /** Whole octaves the arrangement was shifted for playability. */
  octaveShift: number
  /** Source file family. */
  sourceFormat?: 'midi' | 'guitarPro'
  /** Authored tuning, bottom tab line to top tab line, when the source provides one. */
  tuning?: number[]
  /** Number of tab strings: 6 for guitar, 4 for ukulele/bass tab. */
  stringCount: number
  /** Capo fret for authored Guitar Pro arrangements. */
  capo?: number
  /** Guitar Pro track name, when available. */
  trackName?: string
}

export interface KeySelection {
  key: string
  scale: 'major' | 'minor'
}

export interface ParseOptions {
  title?: string
  fileName?: string
  keyLabel?: string
  octaveShift?: number
  targetKey?: KeySelection
  /** Force the tab onto a guitar or ukulele fretboard. */
  tabMode?: 'guitar' | 'ukulele'
}

const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11]
const MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10]
const KEY_TONIC: Record<string, number> = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
  Cb: 11
}

function snapToScale(
  midi: number,
  tonic: number,
  scale: number[],
  preferHigher: boolean
): number {
  const pc = ((midi % 12) + 12) % 12
  const targetPcs = scale.map((degree) => (tonic + degree) % 12)
  let bestPc = targetPcs[0]
  let bestDistance = 13
  for (const targetPc of targetPcs) {
    const direct = Math.abs(targetPc - pc)
    const distance = Math.min(direct, 12 - direct)
    if (
      distance < bestDistance ||
      (distance === bestDistance && (preferHigher ? targetPc > bestPc : targetPc < bestPc))
    ) {
      bestDistance = distance
      bestPc = targetPc
    }
  }
  let delta = bestPc - pc
  if (delta > 6) delta -= 12
  if (delta < -6) delta += 12
  return midi + delta
}

interface RawNote {
  midi: number
  ticks: number
  durationTicks: number
  velocity: number
}

const MIN_GUITAR_MIDI = 40 // low E2
const MAX_GUITAR_MIDI = 81 // A5 — keeps the auto-tab inside a comfortable 17-fret range
const MAX_NOTES_PER_EVENT = 6

function clampToRange(midi: number, minimum: number, maximum: number): number {
  let value = midi
  while (value < minimum) value += 12
  while (value > maximum) value -= 12
  return value
}

function clampToGuitarRange(midi: number): number {
  return clampToRange(midi, MIN_GUITAR_MIDI, MAX_GUITAR_MIDI)
}

function parseKeyOverride(label?: string): { key: string; scale: 'major' | 'minor' } | null {
  if (!label) return null
  const match = label.match(/^\s*([A-Ga-g])([#b]?)\s*(minor|major)?/i)
  if (!match) return null
  const key = `${match[1].toUpperCase()}${match[2] ?? ''}`
  const scale = (match[3] ?? 'major').toLowerCase() === 'minor' ? 'minor' : 'major'
  return { key, scale }
}

const KRUMHANSL_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]
const KRUMHANSL_MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]
const MAJOR_ROOT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
const MINOR_ROOT_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']
const RELATIVE_MINOR: Record<number, number> = {
  0: 9,
  1: 10,
  2: 11,
  3: 0,
  4: 1,
  5: 2,
  6: 3,
  7: 4,
  8: 5,
  9: 6,
  10: 7,
  11: 8
}

function correlation(a: number[], b: number[]): number {
  const meanA = a.reduce((sum, value) => sum + value, 0) / a.length
  const meanB = b.reduce((sum, value) => sum + value, 0) / b.length
  let numerator = 0
  let varianceA = 0
  let varianceB = 0
  for (let index = 0; index < a.length; index++) {
    const x = a[index] - meanA
    const y = b[index] - meanB
    numerator += x * y
    varianceA += x * x
    varianceB += y * y
  }
  return varianceA === 0 || varianceB === 0 ? 0 : numerator / Math.sqrt(varianceA * varianceB)
}

function inferKey(midi: Midi): KeyInfo {
  const histogram = new Array<number>(12).fill(0)
  let total = 0
  for (const track of midi.tracks) {
    if (track.channel === 9) continue
    for (const note of track.notes) {
      const pc = ((note.midi % 12) + 12) % 12
      const weight = Math.max(1, note.durationTicks)
      histogram[pc] += weight
      total += weight
    }
  }
  if (total === 0) return makeKeyInfo('C', 'major')

  const scores: { root: number; mode: 'major' | 'minor'; score: number }[] = []
  for (let root = 0; root < 12; root++) {
    const rotated = Array.from({ length: 12 }, (_, index) => histogram[(root + index) % 12])
    scores.push({ root, mode: 'major', score: correlation(rotated, KRUMHANSL_MAJOR) })
    scores.push({ root, mode: 'minor', score: correlation(rotated, KRUMHANSL_MINOR) })
  }
  scores.sort((a, b) => b.score - a.score)
  const top = scores[0]

  // Prefer the relative minor when it is nearly as strong and the piece begins on that tonic.
  if (top.mode === 'major') {
    const relativeMinorRoot = RELATIVE_MINOR[top.root]
    const relativeMinor = scores.find((entry) => entry.mode === 'minor' && entry.root === relativeMinorRoot)
    const firstNote = midi.tracks
      .flatMap((track) => (track.channel === 9 ? [] : track.notes))
      .sort((a, b) => a.ticks - b.ticks)[0]
    if (
      relativeMinor &&
      relativeMinor.score > top.score - 0.055 &&
      firstNote &&
      ((firstNote.midi % 12) + 12) % 12 === relativeMinorRoot
    ) {
      return makeKeyInfo(MINOR_ROOT_NAMES[relativeMinorRoot], 'minor')
    }
  }

  return top.mode === 'major'
    ? makeKeyInfo(MAJOR_ROOT_NAMES[top.root], 'major')
    : makeKeyInfo(MINOR_ROOT_NAMES[top.root], 'minor')
}

function pickKey(midi: Midi, override?: string): KeyInfo {
  const overridden = parseKeyOverride(override)
  if (overridden) return makeKeyInfo(overridden.key, overridden.scale)
  const signature = midi.header.keySignatures[0]
  if (signature) {
    return makeKeyInfo(signature.key, signature.scale === 'minor' ? 'minor' : 'major')
  }
  return inferKey(midi)
}

function collectNotes(
  midi: Midi,
  octaveShift: number,
  sourceKey: KeyInfo,
  targetKey: KeyInfo | null,
  minimumMidi: number,
  maximumMidi: number
): { notes: RawNote[]; trackCount: number } {
  const notes: RawNote[] = []
  let trackCount = 0
  const shift = octaveShift * 12
  const sourceTonic = KEY_TONIC[sourceKey.key] ?? 0
  const targetTonic = targetKey ? KEY_TONIC[targetKey.key] ?? 0 : sourceTonic
  let interval = targetTonic - sourceTonic
  if (interval > 6) interval -= 12
  if (interval < -6) interval += 12
  const targetScale = targetKey?.scale === 'minor' ? MINOR_SCALE : MAJOR_SCALE
  const sameMode = !targetKey || targetKey.scale === sourceKey.scale
  const preferHigher = targetKey?.scale !== 'minor'

  for (const track of midi.tracks) {
    if (track.channel === 9) continue
    if (track.notes.length > 0) trackCount++
    for (const note of track.notes) {
      let value = note.midi
      if (targetKey) {
        value += interval
        if (!sameMode) value = snapToScale(value, targetTonic, targetScale, preferHigher)
      }
      notes.push({
        midi: clampToRange(value + shift, minimumMidi, maximumMidi),
        ticks: note.ticks,
        durationTicks: note.durationTicks,
        velocity: note.velocity || 0.7
      })
    }
  }
  return { notes, trackCount }
}

function buildMeasures(
  midi: Midi,
  endTick: number,
  firstTimeSignature: [number, number]
): Omit<ScoreMeasure, 'events' | 'startTime' | 'endTime'>[] {
  const ppq = midi.header.ppq
  const changes = [...midi.header.timeSignatures]
    .filter((entry) => entry.timeSignature && entry.timeSignature.length === 2)
    .sort((a, b) => a.ticks - b.ticks)

  if (!changes.length || changes[0].ticks !== 0) {
    changes.unshift({
      ticks: 0,
      timeSignature: firstTimeSignature,
      measures: 0
    } as (typeof changes)[number])
  }

  const meterAt = (tick: number): [number, number] => {
    let current = changes[0].timeSignature as [number, number]
    for (const change of changes) {
      if (change.ticks <= tick) current = change.timeSignature as [number, number]
      else break
    }
    return current
  }

  const nextChangeAfter = (tick: number): number | null => {
    for (const change of changes) {
      if (change.ticks > tick) return change.ticks
    }
    return null
  }

  const measures: Omit<ScoreMeasure, 'events' | 'startTime' | 'endTime'>[] = []
  let tick = 0
  let index = 0
  let previousSignature: string | null = null
  const targetEnd = Math.max(endTick, ppq * 4)

  while (tick < targetEnd || index === 0) {
    const [numerator, denominator] = meterAt(tick)
    const beats = (numerator * 4) / denominator
    const naturalLength = Math.max(1, Math.round(beats * ppq))
    const nextChange = nextChangeAfter(tick)
    const end = nextChange !== null && nextChange < tick + naturalLength ? nextChange : tick + naturalLength
    if (end <= tick) break
    const signatureKey = `${numerator}/${denominator}`
    measures.push({
      index,
      sourceIndex: index,
      startTick: tick,
      endTick: end,
      timeSignature: [numerator, denominator],
      beats,
      showTimeSignature: signatureKey !== previousSignature
    })
    previousSignature = signatureKey
    tick = end
    index++
  }

  return measures
}

const GP_EXTENSION = /\.(gp|gpx|gp3|gp4|gp5)$/i

const GP_KEY_NAMES: Record<number, string> = {
  [-7]: 'Cb',
  [-6]: 'Gb',
  [-5]: 'Db',
  [-4]: 'Ab',
  [-3]: 'Eb',
  [-2]: 'Bb',
  [-1]: 'F',
  0: 'C',
  1: 'G',
  2: 'D',
  3: 'A',
  4: 'E',
  5: 'B',
  6: 'F#',
  7: 'C#'
}

function isGuitarProData(data: Uint8Array, fileName?: string): boolean {
  if (fileName && GP_EXTENSION.test(fileName)) return true
  // .gp and .gpx files are ZIP containers.
  return data.length > 4 && data[0] === 0x50 && data[1] === 0x4b && data[2] === 0x03 && data[3] === 0x04
}

function gpKeyInfo(score: ReturnType<typeof alphaTabImporter.ScoreLoader.loadScoreFromBytes>): KeyInfo {
  const first = score.masterBars[0]
  return makeKeyInfo(
    GP_KEY_NAMES[first?.keySignature ?? 0] ?? 'C',
    first?.keySignatureType === 1 ? 'minor' : 'major'
  )
}

function gpVelocity(dynamics: number): number {
  return Math.max(0.25, Math.min(0.96, 0.5 + dynamics * 0.06))
}

interface GpNote {
  midi: number
  position: TabPosition
  velocity: number
}

interface GpGroup {
  tick: number
  durationTicks: number
  notes: Map<string, GpNote>
  authoredChord?: AuthoredChordVoicing | null
}

function parseGuitarProScore(data: Uint8Array, options: ParseOptions): Score {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data)
  const gpScore = alphaTabImporter.ScoreLoader.loadScoreFromBytes(
    bytes,
    new AlphaTabSettings()
  )

  const masterBars = gpScore.masterBars
  if (masterBars.length === 0) throw new Error('This Guitar Pro file has no bars.')

  const track =
    gpScore.tracks.find((candidate) =>
      candidate.staves.some((staff) =>
        staff.bars.some((bar) =>
          bar.voices.some((voice) => voice.beats.some((beat) => beat.notes.length > 0))
        )
      )
    ) ?? gpScore.tracks[0]
  const staff =
    track?.staves.find((candidate) =>
      candidate.bars.some((bar) =>
        bar.voices.some((voice) => voice.beats.some((beat) => beat.notes.length > 0))
      )
    ) ?? track?.staves[0]
  if (!track || !staff) throw new Error('This Guitar Pro file has no playable guitar staff.')

  const ppq = 960
  const grid = ppq / 4
  const bpm = Math.round((gpScore.tempo || masterBars[0].tempoAutomations[0]?.value || 120) * 10) / 10
  const secondsPerTick = 60 / bpm / ppq
  const octaveShift = options.octaveShift ?? 0
  const sourceKey = parseKeyOverride(options.keyLabel)
    ? makeKeyInfo(parseKeyOverride(options.keyLabel)!.key, parseKeyOverride(options.keyLabel)!.scale)
    : gpKeyInfo(gpScore)
  const targetKeyInfo = options.targetKey
    ? makeKeyInfo(options.targetKey.key, options.targetKey.scale)
    : null
  const key = targetKeyInfo ?? sourceKey

  const nativeTuning = staff.stringTuning?.tunings
    ? [...staff.stringTuning.tunings].reverse()
    : GUITAR_TUNING
  const nativeStringCount = nativeTuning.length
  const useUkulele = options.tabMode === 'ukulele'
  const tuning = useUkulele ? UKULELE_TUNING : nativeTuning
  const stringCount = tuning.length
  const maxFret = stringCount === 4 ? 12 : 17
  const minimumMidi = Math.min(...tuning)
  const maximumMidi = Math.max(...tuning) + maxFret

  const sourceTonic = KEY_TONIC[sourceKey.key] ?? 0
  const targetTonic = targetKeyInfo ? (KEY_TONIC[targetKeyInfo.key] ?? 0) : sourceTonic
  let interval = targetTonic - sourceTonic
  if (interval > 6) interval -= 12
  if (interval < -6) interval += 12
  const targetScale = targetKeyInfo?.scale === 'minor' ? MINOR_SCALE : MAJOR_SCALE
  const sameMode = !targetKeyInfo || targetKeyInfo.scale === sourceKey.scale
  const preferHigher = targetKeyInfo?.scale !== 'minor'
  const transposing = Boolean(targetKeyInfo) || octaveShift !== 0 || useUkulele
  // Authored string/fret positions and chord diagrams only match the source key,
  // octave and instrument. Once an arrangement is re-fingered they would be wrong.
  const preserveAuthored = !transposing
  const hasAuthoredChords = preserveAuthored && (staff.chords?.size ?? 0) > 0

  const transformPitch = (midi: number): number => {
    if (!transposing) return midi
    let value = midi
    if (targetKeyInfo) {
      value += interval
      if (!sameMode) value = snapToScale(value, targetTonic, targetScale, preferHigher)
    }
    return clampToRange(value + octaveShift * 12, minimumMidi, maximumMidi)
  }

  let previousSignature: string | null = null
  const measures: ScoreMeasure[] = masterBars.map((masterBar, index) => {
    const [numerator, denominator] = [
      masterBar.timeSignatureNumerator,
      masterBar.timeSignatureDenominator
    ]
    const signature = `${numerator}/${denominator}`
    const measure: ScoreMeasure = {
      index,
      sourceIndex: index,
      startTick: masterBar.start,
      endTick: masterBar.start + masterBar.calculateDuration(),
      startTime: masterBar.start * secondsPerTick,
      endTime: (masterBar.start + masterBar.calculateDuration()) * secondsPerTick,
      timeSignature: [numerator, denominator],
      beats: (numerator * 4) / denominator,
      showTimeSignature: signature !== previousSignature,
      events: []
    }
    previousSignature = signature
    return measure
  })

  const measureForTick = (tick: number): number => {
    for (let index = measures.length - 1; index >= 0; index--) {
      if (tick >= measures[index].startTick) return index
    }
    return 0
  }

  const groups = new Map<number, GpGroup>()
  const tieOpen = new Map<string, GpGroup>()
  let rawNoteCount = 0
  let activeChord: AuthoredChordVoicing | null = null

  for (let barIndex = 0; barIndex < staff.bars.length; barIndex++) {
    const bar = staff.bars[barIndex]
    const masterBar = bar.masterBar ?? masterBars[barIndex]
    if (!masterBar) continue
    for (let voiceIndex = 0; voiceIndex < bar.voices.length; voiceIndex++) {
      const voice = bar.voices[voiceIndex]
      for (const beat of voice.beats) {
        if (preserveAuthored && beat.chord) {
          const chord = beat.chord
          activeChord = {
            name: chord.name?.trim() ?? '',
            firstFret: Number.isFinite(chord.firstFret) ? chord.firstFret : 0,
            strings: Array.isArray(chord.strings) ? [...chord.strings] : [],
            barreFrets: Array.isArray(chord.barreFrets) ? [...chord.barreFrets] : [],
            showName: chord.showName !== false
          }
        }

        if (beat.notes.length === 0) continue
        // Grace notes do not occupy a rhythmic slot in the playback timeline.
        if (beat.graceType) continue

        const tick = masterBar.start + beat.playbackStart
        const duration = Math.max(1, beat.playbackDuration)
        const velocity = gpVelocity(beat.dynamics ?? 4)
        let group = groups.get(tick)
        const fresh: GpNote[] = []

        for (const note of beat.notes) {
          if (note.isPercussion || note.isDead) continue
          const midi = note.realValue
          if (!Number.isFinite(midi) || midi <= 0) continue
          rawNoteCount++
          const stringIndex = Math.max(0, Math.min(nativeStringCount - 1, note.string - 1))
          const stringNumber = nativeStringCount - stringIndex
          const fret = Number.isFinite(note.fret) ? note.fret : 0
          const tieKey = `${voiceIndex}:${note.string}:${fret}:${midi}`
          const midiKey = `${voiceIndex}:midi:${midi}`

          if (note.isTieDestination) {
            const previous = tieOpen.get(tieKey) ?? tieOpen.get(midiKey)
            if (previous) {
              previous.durationTicks = Math.max(previous.durationTicks, tick + duration - previous.tick)
              continue
            }
          }

          fresh.push({
            midi: transformPitch(midi),
            position: { stringIndex, stringNumber, fret },
            velocity
          })
        }

        if (fresh.length > 0) {
          if (!group) {
            group = { tick, durationTicks: duration, notes: new Map() }
            groups.set(tick, group)
          }
          if (!group.authoredChord && activeChord) group.authoredChord = activeChord
          group.durationTicks = Math.max(group.durationTicks, duration)
          for (const note of fresh) {
            group.notes.set(`${note.position.stringIndex}:${note.position.fret}:${note.midi}`, note)
          }
        }

        for (const note of beat.notes) {
          if (note.isPercussion || note.isDead) continue
          const midi = note.realValue
          if (!Number.isFinite(midi) || midi <= 0) continue
          const stringIndex = Math.max(0, Math.min(nativeStringCount - 1, note.string - 1))
          const fret = Number.isFinite(note.fret) ? note.fret : 0
          const tieKey = `${voiceIndex}:${note.string}:${fret}:${midi}`
          const midiKey = `${voiceIndex}:midi:${midi}`
          if (note.isTieOrigin) {
            const target = tieOpen.get(tieKey) ?? tieOpen.get(midiKey) ?? group
            if (target) {
              tieOpen.set(tieKey, target)
              tieOpen.set(midiKey, target)
            }
          } else if (!note.isTieDestination) {
            tieOpen.delete(tieKey)
            tieOpen.delete(midiKey)
          }
        }
      }
    }
  }

  const sortedGroups = Array.from(groups.values()).sort((a, b) => a.tick - b.tick)
  let handCenter = 3
  const events: ScoreEvent[] = []

  for (const group of sortedGroups) {
    const notes = Array.from(group.notes.values())
    if (notes.length === 0) continue
    const measureIndex = measureForTick(group.tick)
    const measure = measures[measureIndex]
    if (!measure) continue

    const uniqueByMidi = new Map<number, GpNote>()
    for (const note of notes) {
      const existing = uniqueByMidi.get(note.midi)
      if (!existing || note.velocity > existing.velocity) uniqueByMidi.set(note.midi, note)
    }
    const played = Array.from(uniqueByMidi.values()).sort((a, b) => a.midi - b.midi)
    const pitches = played.map((note) => note.midi)

    let positions: TabPosition[]
    if (transposing) {
      const fingering = assignFingering(pitches, handCenter, { tuning, maxFret })
      handCenter = fingering.handCenter
      positions = fingering.positions
    } else {
      positions = played.map((note) => note.position).sort((a, b) => a.stringIndex - b.stringIndex)
    }

    const available = Math.max(grid, measure.endTick - group.tick)
    const durationTicks = Math.min(
      Math.max(grid, Math.round(group.durationTicks / grid) * grid),
      available
    )
    const chord = identifyChord(pitches, key)
    const authoredChord = group.authoredChord ?? null
    // Authored chord diagrams carry their own position. Files without chord
    // diagrams get a per-measure position inferred after the events are grouped.
    let positionFret = 0
    if (preserveAuthored && authoredChord && authoredChord.firstFret > 1) {
      positionFret = authoredChord.firstFret
    }
    events.push({
      id: `e${events.length}`,
      index: events.length,
      sourceIndex: events.length,
      startTick: group.tick,
      durationTicks,
      startTime: group.tick * secondsPerTick,
      endTime: (group.tick + durationTicks) * secondsPerTick,
      duration: durationTicks * secondsPerTick,
      midiNotes: pitches,
      positions,
      noteNames: pitches.map((pitch) => spellPitch(pitch, key).name),
      chord,
      chordShape: formatChordShape(positions, stringCount),
      authoredChord,
      positionFret,
      measureIndex,
      measureOffsetTicks: group.tick - measure.startTick,
      velocity: Math.max(...played.map((note) => note.velocity)),
      dropped: []
    })
  }

  events.forEach((event, index) => {
    event.index = index
    event.id = `e${index}`
  })

  for (const event of events) {
    measures[event.measureIndex]?.events.push(event)
  }

  // Without authored chord diagrams, infer one hand position per measure. Open
  // strings are ambiguous (they can ring from any position), so they stay at 0.
  if (preserveAuthored && !hasAuthoredChords) {
    for (const measure of measures) {
      if (measure.events.length === 0) continue
      const frets = measure.events.flatMap((event) =>
        event.positions.map((position) => position.fret)
      )
      const hasOpenString = frets.some((fret) => fret === 0)
      const fretted = frets.filter((fret) => fret > 0)
      const minFret = fretted.length ? Math.min(...fretted) : 0
      const positionFret = !hasOpenString && minFret > 2 ? minFret : 0
      for (const event of measure.events) event.positionFret = positionFret
    }
  }

  const duration = Math.max(...measures.map((measure) => measure.endTime), 0)
  const lowestMidi = Math.min(...events.flatMap((event) => event.midiNotes))
  const highestMidi = Math.max(...events.flatMap((event) => event.midiNotes))
  const noteCount =
    rawNoteCount > 0 ? rawNoteCount : events.reduce((sum, event) => sum + event.midiNotes.length, 0)

  return {
    title: options.title ?? gpScore.title ?? 'Guitar Pro study',
    bpm,
    ppq,
    grid,
    timeSignature: measures[0]?.timeSignature ?? [4, 4],
    key,
    measures,
    events,
    duration,
    noteCount,
    trackCount: gpScore.tracks.filter((candidate) =>
      candidate.staves.some((candidateStaff) =>
        candidateStaff.bars.some((bar) =>
          bar.voices.some((voice) => voice.beats.some((beat) => beat.notes.length > 0))
        )
      )
    ).length,
    lowestMidi,
    highestMidi,
    octaveShift,
    sourceFormat: 'guitarPro',
    tuning,
    stringCount,
    capo: transposing ? 0 : staff.capo ?? 0,
    trackName: track.name
  }
}

export function parseScore(data: Uint8Array | ArrayBuffer, options: ParseOptions = {}): Score {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data)
  if (isGuitarProData(bytes, options.fileName)) {
    return parseGuitarProScore(bytes, options)
  }

  const midi = new Midi(bytes)
  const ppq = midi.header.ppq
  const bpm = midi.header.tempos[0]?.bpm ?? 120
  const firstSignature = (midi.header.timeSignatures[0]?.timeSignature ?? [4, 4]) as [number, number]
  const grid = Math.max(1, Math.round(ppq / 4)) // sixteenth-note grid
  const secondsPerTick = 60 / bpm / ppq
  const octaveShift = options.octaveShift ?? 0
  const tabMode = options.tabMode ?? 'guitar'
  const tuning = tabMode === 'ukulele' ? UKULELE_TUNING : GUITAR_TUNING
  const stringCount = tuning.length
  const maxFret = stringCount === 4 ? 12 : 17
  const minimumMidi = Math.min(...tuning)
  const maximumMidi = Math.max(...tuning) + maxFret

  const sourceKey = pickKey(midi, options.keyLabel)
  const targetKeyInfo = options.targetKey
    ? makeKeyInfo(options.targetKey.key, options.targetKey.scale)
    : null
  const key = targetKeyInfo ?? sourceKey

  const { notes: rawNotes, trackCount } = collectNotes(
    midi,
    octaveShift,
    sourceKey,
    targetKeyInfo,
    minimumMidi,
    maximumMidi
  )
  if (rawNotes.length === 0) {
    throw new Error('This MIDI file does not contain any playable notes.')
  }

  const grouped = new Map<number, RawNote[]>()
  for (const note of rawNotes) {
    const startTick = Math.max(0, Math.round(note.ticks / grid) * grid)
    const durationTicks = Math.max(grid, Math.round(note.durationTicks / grid) * grid)
    const bucket = grouped.get(startTick)
    if (bucket) bucket.push({ ...note, ticks: startTick, durationTicks })
    else grouped.set(startTick, [{ ...note, ticks: startTick, durationTicks }])
  }

  // Merge repeated pitches at the same onset, then keep a playable six-note voicing.
  const merged: { tick: number; notes: RawNote[] }[] = []
  for (const [tick, bucket] of Array.from(grouped.entries()).sort((a, b) => a[0] - b[0])) {
    const byMidi = new Map<number, RawNote>()
    for (const note of bucket) {
      const existing = byMidi.get(note.midi)
      if (!existing || note.velocity > existing.velocity) byMidi.set(note.midi, note)
    }
    const voicing = Array.from(byMidi.values())
      .sort((a, b) => a.midi - b.midi)
      .slice(0, MAX_NOTES_PER_EVENT)
    merged.push({ tick, notes: voicing })
  }

  const lastNoteEnd = Math.max(
    ...rawNotes.map((note) => {
      const startTick = Math.max(0, Math.round(note.ticks / grid) * grid)
      return startTick + Math.max(grid, Math.round(note.durationTicks / grid) * grid)
    })
  )

  const measureShells = buildMeasures(midi, lastNoteEnd, firstSignature)
  const measureForTick = (tick: number): number => {
    for (let i = measureShells.length - 1; i >= 0; i--) {
      if (tick >= measureShells[i].startTick) return i
    }
    return 0
  }

  let handCenter = 3
  const events: ScoreEvent[] = []

  for (const group of merged) {
    const measureIndex = measureForTick(group.tick)
    const measure = measureShells[measureIndex]
    const notes = group.notes
    if (!notes.length) continue

    const pitches = notes.map((note) => note.midi)
    const fingering = assignFingering(pitches, handCenter, { tuning, maxFret })
    handCenter = fingering.handCenter
    const chord = identifyChord(pitches, key)
    const eventMeasure = measure

    // A note may ring from one measure into the next; the notation is clipped to the bar,
    // which keeps each measure self-contained and easy to read.
    const available = Math.max(grid, eventMeasure.endTick - group.tick)
    const durationTicks = Math.min(
      Math.max(grid, Math.round(notes[0].durationTicks / grid) * grid),
      available
    )

    const noteNames = pitches.map((pitch) => spellPitch(pitch, key).name)
    events.push({
      id: `e${events.length}`,
      index: events.length,
      sourceIndex: events.length,
      startTick: group.tick,
      durationTicks,
      startTime: group.tick * secondsPerTick,
      endTime: (group.tick + durationTicks) * secondsPerTick,
      duration: durationTicks * secondsPerTick,
      midiNotes: pitches,
      positions: fingering.positions,
      noteNames,
      chord,
      chordShape: formatChordShape(fingering.positions, stringCount),
      measureIndex,
      measureOffsetTicks: group.tick - eventMeasure.startTick,
      velocity: Math.max(...notes.map((note) => note.velocity)),
      dropped: fingering.dropped
    })
  }

  // Re-index after any filtered events.
  events.forEach((event, index) => {
    event.index = index
    event.id = `e${index}`
  })

  const measures: ScoreMeasure[] = measureShells.map((shell) => ({
    ...shell,
    startTime: shell.startTick * secondsPerTick,
    endTime: shell.endTick * secondsPerTick,
    events: []
  }))

  for (const event of events) {
    const measure = measures[event.measureIndex]
    if (!measure) continue
    measure.events.push(event)
    // Keep playback visual timing in sync with the clipped notation.
    event.endTime = Math.min(event.endTime, measure.endTime)
  }

  const duration = Math.max(...measures.map((measure) => measure.endTime), 0)
  const lowestMidi = Math.min(...events.flatMap((event) => event.midiNotes))
  const highestMidi = Math.max(...events.flatMap((event) => event.midiNotes))

  return {
    title: options.title ?? 'Untitled study',
    bpm: Math.round(bpm * 10) / 10,
    ppq,
    grid,
    timeSignature: firstSignature,
    key,
    measures,
    events,
    duration,
    noteCount: rawNotes.length,
    trackCount,
    lowestMidi,
    highestMidi,
    octaveShift,
    sourceFormat: 'midi',
    tuning,
    stringCount
  }
}

export function scoreSecondsToTick(seconds: number, score: Score): number {
  return Math.round((seconds / 60) * score.bpm * score.ppq)
}

export function tickToScoreSeconds(tick: number, score: Score): number {
  return (tick / score.ppq) * (60 / score.bpm)
}

/**
 * Reduces a dense piano-derived score to a single-note guitar line. The note
 * closest to the guitar's melody register is kept at each onset, then the line
 * is re-fingered so it stays in a comfortable position.
 */
export function lineScore(score: Score): Score {
  let handCenter = 3
  const events: ScoreEvent[] = []

  for (const event of score.events) {
    if (event.midiNotes.length === 0) continue

    const target = 60 // C4
    let chosenIndex = 0
    let bestScore = Number.POSITIVE_INFINITY
    event.midiNotes.forEach((midi, index) => {
      const distance = Math.abs(midi - target)
      const bassPenalty = midi < 52 ? 5 : 0
      const candidateScore = distance + bassPenalty
      if (candidateScore < bestScore) {
        bestScore = candidateScore
        chosenIndex = index
      }
    })

    const midi = event.midiNotes[chosenIndex]
    const fingering = assignFingering([midi], handCenter, {
      tuning: score.tuning,
      maxFret: score.stringCount === 4 ? 12 : 17
    })
    handCenter = fingering.handCenter

    events.push({
      ...event,
      index: events.length,
      id: `e${events.length}`,
      midiNotes: [midi],
      positions: fingering.positions,
      noteNames: [spellPitch(midi, score.key).name],
      chord: null,
      chordShape: '',
      authoredChord: null,
      positionFret: 0,
      dropped: []
    })
  }

  const measures = score.measures.map((measure) => ({ ...measure, events: [] as ScoreEvent[] }))
  for (const event of events) {
    measures[event.measureIndex]?.events.push(event)
  }

  const allNotes = events.flatMap((event) => event.midiNotes)
  return {
    ...score,
    measures,
    events,
    noteCount: events.length,
    lowestMidi: allNotes.length > 0 ? Math.min(...allNotes) : score.lowestMidi,
    highestMidi: allNotes.length > 0 ? Math.max(...allNotes) : score.highestMidi
  }
}
