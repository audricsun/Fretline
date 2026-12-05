export const CHROMATIC_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
export const CHROMATIC_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']

const MAJOR_SHARP_COUNT: Record<string, number> = {
  C: 0,
  G: 1,
  D: 2,
  A: 3,
  E: 4,
  B: 5,
  'F#': 6,
  'C#': 7
}

const MAJOR_FLAT_COUNT: Record<string, number> = {
  F: 1,
  Bb: 2,
  Eb: 3,
  Ab: 4,
  Db: 5,
  Gb: 6,
  Cb: 7
}

const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B']
const FLAT_ORDER = ['B', 'E', 'A', 'D', 'G', 'C', 'F']

const MINOR_TO_MAJOR: Record<string, string> = {
  A: 'C',
  E: 'G',
  B: 'D',
  'F#': 'A',
  'C#': 'E',
  'G#': 'B',
  'D#': 'F#',
  'A#': 'C#',
  D: 'F',
  G: 'Bb',
  C: 'Eb',
  F: 'Ab',
  Bb: 'Db',
  Eb: 'Gb'
}

export interface KeyInfo {
  /** e.g. "A minor" or "C major" */
  label: string
  /** key as stored in the MIDI header */
  key: string
  scale: 'major' | 'minor'
  /** key used by VexFlow and for spelling decisions */
  majorKey: string
  preferFlats: boolean
  signature: Record<string, '#' | 'b'>
}

function accidentalMap(majorKey: string): Record<string, '#' | 'b'> {
  const result: Record<string, '#' | 'b'> = {}
  const sharpCount = MAJOR_SHARP_COUNT[majorKey]
  if (typeof sharpCount === 'number') {
    SHARP_ORDER.slice(0, sharpCount).forEach((letter) => (result[letter] = '#'))
    return result
  }
  const flatCount = MAJOR_FLAT_COUNT[majorKey]
  if (typeof flatCount === 'number') {
    FLAT_ORDER.slice(0, flatCount).forEach((letter) => (result[letter] = 'b'))
  }
  return result
}

export function makeKeyInfo(key: string | undefined, scale: 'major' | 'minor' = 'major'): KeyInfo {
  const normalized = (key ?? 'C').trim()
  const safeScale: 'major' | 'minor' = scale === 'minor' ? 'minor' : 'major'
  const majorKey =
    safeScale === 'minor'
      ? (MINOR_TO_MAJOR[normalized] ?? 'C')
      : normalized in MAJOR_SHARP_COUNT || normalized in MAJOR_FLAT_COUNT
        ? normalized
        : 'C'
  const preferFlats = majorKey in MAJOR_FLAT_COUNT
  return {
    label: `${normalized}${safeScale === 'minor' ? ' minor' : ' major'}`,
    key: normalized,
    scale: safeScale,
    majorKey,
    preferFlats,
    signature: accidentalMap(majorKey)
  }
}

export function pcName(pc: number, preferFlats = false): string {
  const table = preferFlats ? CHROMATIC_FLAT : CHROMATIC_SHARP
  return table[((pc % 12) + 12) % 12]
}

export type TuningNameStyle = 'auto' | 'sharps' | 'flats'

export const TUNING_NAME_STYLES: TuningNameStyle[] = ['auto', 'sharps', 'flats']

export const TUNING_NAME_LABELS: Record<TuningNameStyle, string> = {
  auto: 'Auto',
  sharps: 'Sharps',
  flats: 'Flats'
}

export function tuningName(midi: number, style: TuningNameStyle, keyPrefersFlats: boolean): string {
  const preferFlats = style === 'flats' || (style === 'auto' && keyPrefersFlats)
  return pcName(((midi % 12) + 12) % 12, preferFlats)
}

export interface SpelledPitch {
  letter: string
  accidental: '' | '#' | 'b'
  octave: number
  vexKey: string
  /** accidental that must be printed because it differs from the key signature */
  explicitAccidental: '' | '#' | 'b' | 'n'
  name: string
  pc: number
}

export function spellPitch(midi: number, key: KeyInfo): SpelledPitch {
  const pc = ((midi % 12) + 12) % 12
  const name = pcName(pc, key.preferFlats)
  const letter = name[0].toLowerCase()
  const accidental = name.length > 1 ? (name[1] as '#' | 'b') : ''
  const expected = key.signature[name[0]]
  let explicitAccidental: SpelledPitch['explicitAccidental'] = ''
  if (accidental !== expected) {
    if (!accidental && expected) explicitAccidental = 'n'
    else if (accidental) explicitAccidental = accidental
  }
  const octave = Math.floor(midi / 12) - 1
  const vexKey = `${letter}${accidental}/${octave}`
  return {
    letter,
    accidental,
    octave,
    vexKey,
    explicitAccidental,
    name: `${name[0]}${accidental === '#' ? '♯' : accidental === 'b' ? '♭' : ''}${octave}`,
    pc
  }
}

export function midiNoteLabel(midi: number, key?: KeyInfo): string {
  return key
    ? spellPitch(midi, key).name
    : `${CHROMATIC_SHARP[midi % 12]}${Math.floor(midi / 12) - 1}`
}

export interface ChordTemplate {
  suffix: string
  quality: string
  intervals: number[]
}

export const CHORD_TEMPLATES: ChordTemplate[] = [
  { suffix: '', quality: 'major', intervals: [0, 4, 7] },
  { suffix: 'm', quality: 'minor', intervals: [0, 3, 7] },
  { suffix: '7', quality: 'dominant 7th', intervals: [0, 4, 7, 10] },
  { suffix: 'm7', quality: 'minor 7th', intervals: [0, 3, 7, 10] },
  { suffix: 'maj7', quality: 'major 7th', intervals: [0, 4, 7, 11] },
  { suffix: '6', quality: 'major 6th', intervals: [0, 4, 7, 9] },
  { suffix: 'm6', quality: 'minor 6th', intervals: [0, 3, 7, 9] },
  { suffix: 'sus2', quality: 'suspended 2nd', intervals: [0, 2, 7] },
  { suffix: 'sus4', quality: 'suspended 4th', intervals: [0, 5, 7] },
  { suffix: 'dim', quality: 'diminished', intervals: [0, 3, 6] },
  { suffix: 'aug', quality: 'augmented', intervals: [0, 4, 8] },
  { suffix: 'm7b5', quality: 'half-diminished', intervals: [0, 3, 6, 10] },
  { suffix: 'add9', quality: 'added 9th', intervals: [0, 2, 4, 7] },
  { suffix: '5', quality: 'power chord', intervals: [0, 7] }
]

export interface ChordInfo {
  name: string
  root: number
  suffix: string
  quality: string
  pitchClasses: number[]
  displayNotes: string[]
}

export function identifyChord(midiNotes: number[], key: KeyInfo): ChordInfo | null {
  if (midiNotes.length < 2) return null
  const unique = Array.from(new Set(midiNotes.map((m) => ((m % 12) + 12) % 12))).sort(
    (a, b) => a - b
  )
  const bass = ((Math.min(...midiNotes) % 12) + 12) % 12
  let best: { info: ChordInfo; score: number } | null = null

  for (let root = 0; root < 12; root++) {
    for (const template of CHORD_TEMPLATES) {
      const expected = Array.from(new Set(template.intervals.map((i) => (root + i) % 12))).sort(
        (a, b) => a - b
      )
      const exact = expected.length === unique.length && expected.every((pc, i) => pc === unique[i])
      if (!exact) continue
      let score = template.intervals.length * 10
      if (root === bass) score += 8
      if (template.suffix === '') score += 2
      if (template.suffix === 'm') score += 1
      if (!best || score > best.score) {
        best = {
          score,
          info: {
            name: `${pcName(root, key.preferFlats)}${template.suffix}`,
            root,
            suffix: template.suffix,
            quality: template.quality,
            pitchClasses: expected,
            displayNotes: unique.map((pc) => pcName(pc, key.preferFlats))
          }
        }
      }
    }
  }

  if (best) return best.info

  // Fall back to a pitch-class description for voicings we do not recognise.
  if (unique.length >= 3) {
    return {
      name: unique.map((pc) => pcName(pc, key.preferFlats)).join(' '),
      root: bass,
      suffix: '',
      quality: 'voicing',
      pitchClasses: unique,
      displayNotes: unique.map((pc) => pcName(pc, key.preferFlats))
    }
  }
  return null
}

/** Returns true when the given pitch class belongs to a chord. */
export function chordContains(info: ChordInfo | null, pc: number): boolean {
  return !!info && info.pitchClasses.includes(((pc % 12) + 12) % 12)
}
