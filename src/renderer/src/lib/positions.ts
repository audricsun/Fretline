import { GUITAR_TUNING, UKULELE_TUNING, type TabPosition } from './fingering'
import { CHORD_TEMPLATES, pcName } from './theory'

export type PositionInstrument = 'guitar' | 'ukulele'
export type PositionQuality = 'major' | 'minor' | '7' | 'maj7' | 'm7'

export interface PositionVoicing {
  id: string
  instrument: PositionInstrument
  root: number
  quality: PositionQuality
  name: string
  /** Human-readable shape family, e.g. "Open", "E shape", "C shape". */
  shapeName: string
  /** Frets per string, lowest string first. -1 means the string is muted. */
  frets: number[]
  /** Frets held by a barre. */
  barreFrets: number[]
  /** Hand position: 0 = open, otherwise the index-finger fret. */
  position: number
  tags: string[]
}

export const COMMON_POSITIONS: readonly number[] = [0, 1, 2, 3, 5, 7, 9, 12]

export const QUALITY_LABELS: Record<PositionQuality, string> = {
  major: 'Major',
  minor: 'Minor',
  '7': 'Dominant 7th',
  maj7: 'Major 7th',
  m7: 'Minor 7th'
}

const QUALITY_SUFFIX: Record<PositionQuality, string> = {
  major: '',
  minor: 'm',
  '7': '7',
  maj7: 'maj7',
  m7: 'm7'
}

const TUNINGS: Record<PositionInstrument, number[]> = {
  guitar: GUITAR_TUNING,
  ukulele: UKULELE_TUNING
}

const STRING_COUNTS: Record<PositionInstrument, number> = {
  guitar: GUITAR_TUNING.length,
  ukulele: UKULELE_TUNING.length
}

export function stringCountFor(instrument: PositionInstrument): number {
  return STRING_COUNTS[instrument]
}

export function tuningFor(instrument: PositionInstrument): number[] {
  return TUNINGS[instrument]
}

function expectedPitchClasses(root: number, quality: PositionQuality): number[] {
  const template = CHORD_TEMPLATES.find((candidate) => candidate.suffix === QUALITY_SUFFIX[quality])
  return template ? template.intervals.map((interval) => (root + interval) % 12) : []
}

function shapePitchClasses(frets: number[], tuning: number[]): number[] {
  return frets
    .map((fret, stringIndex) => (fret >= 0 ? (((tuning[stringIndex] + fret) % 12) + 12) % 12 : -1))
    .filter((pitchClass) => pitchClass >= 0)
}

/**
 * Shapes are verified against their chord tones before they enter the catalog.
 * This keeps generated movable shapes honest and makes hand-written additions
 * safe to extend.
 */
function isValidVoicing(
  instrument: PositionInstrument,
  root: number,
  quality: PositionQuality,
  frets: number[]
): boolean {
  if (frets.length !== STRING_COUNTS[instrument]) return false
  const expected = new Set(expectedPitchClasses(root, quality))
  const notes = shapePitchClasses(frets, TUNINGS[instrument])
  if (notes.length === 0 || !notes.includes(root)) return false
  if (notes.some((pitchClass) => !expected.has(pitchClass))) return false

  if (quality === 'major' || quality === 'minor') {
    return expected.size > 0 && [...expected].every((pitchClass) => notes.includes(pitchClass))
  }

  // Seventh chords often omit the fifth; the root, third and seventh carry the sound.
  const third = (root + (quality === 'm7' ? 3 : 4)) % 12
  const seventh = (root + (quality === 'maj7' ? 11 : 10)) % 12
  return [root, third, seventh].every((pitchClass) => notes.includes(pitchClass))
}

function makeVoicing(
  instrument: PositionInstrument,
  root: number,
  quality: PositionQuality,
  shapeName: string,
  frets: number[],
  barreFrets: number[] = []
): PositionVoicing | null {
  if (!isValidVoicing(instrument, root, quality, frets)) return null
  const position = barreFrets.length > 0 ? Math.min(...barreFrets) : 0
  return {
    id: `${instrument}-${root}-${quality}-${shapeName}-${frets.join('-')}`,
    instrument,
    root,
    quality,
    name: `${pcName(root)}${QUALITY_SUFFIX[quality]}`,
    shapeName,
    frets: [...frets],
    barreFrets: [...barreFrets],
    position,
    tags: position === 0 ? ['open'] : ['barre', 'movable']
  }
}

function addOpen(
  catalog: PositionVoicing[],
  instrument: PositionInstrument,
  root: number,
  quality: PositionQuality,
  frets: number[],
  shapeName = 'Open'
): void {
  const voicing = makeVoicing(instrument, root, quality, shapeName, frets)
  if (voicing) catalog.push(voicing)
}

function addMovable(
  catalog: PositionVoicing[],
  instrument: PositionInstrument,
  root: number,
  quality: PositionQuality,
  shapeName: string,
  openRoot: number,
  relativeFrets: number[]
): void {
  const offset = (((root - openRoot) % 12) + 12) % 12
  const barreFrets = offset === 0 ? [0, 12] : [offset]
  for (const barreFret of barreFrets) {
    if (barreFret !== 0 && !COMMON_POSITIONS.includes(barreFret)) {
      continue
    }
    const frets = relativeFrets.map((fret) => (fret < 0 ? -1 : fret + barreFret))
    const voicing = makeVoicing(
      instrument,
      root,
      quality,
      shapeName,
      frets,
      barreFret > 0 ? [barreFret] : []
    )
    if (voicing) catalog.push(voicing)
  }
}

function buildGuitar(catalog: PositionVoicing[]): void {
  const open: Array<[number, PositionQuality, number[]]> = [
    [0, 'major', [-1, 3, 2, 0, 1, 0]], // C
    [9, 'major', [-1, 0, 2, 2, 2, 0]], // A
    [7, 'major', [3, 2, 0, 0, 0, 3]], // G
    [4, 'major', [0, 2, 2, 1, 0, 0]], // E
    [2, 'major', [-1, -1, 0, 2, 3, 2]], // D
    [9, 'minor', [-1, 0, 2, 2, 1, 0]], // Am
    [4, 'minor', [0, 2, 2, 0, 0, 0]], // Em
    [2, 'minor', [-1, -1, 0, 2, 3, 1]], // Dm
    [9, '7', [-1, 0, 2, 0, 2, 0]], // A7
    [4, '7', [0, 2, 0, 1, 0, 0]], // E7
    [7, '7', [3, 2, 0, 0, 0, 1]], // G7
    [2, '7', [-1, -1, 0, 2, 1, 2]], // D7
    [0, '7', [-1, 3, 2, 3, 1, 0]], // C7
    [11, '7', [-1, 2, 1, 2, 0, 2]], // B7
    [0, 'maj7', [-1, 3, 2, 0, 0, 0]], // Cmaj7
    [7, 'maj7', [3, 2, 0, 0, 0, 2]], // Gmaj7
    [9, 'm7', [-1, 0, 2, 0, 1, 0]], // Am7
    [4, 'm7', [0, 2, 0, 0, 0, 0]], // Em7
    [2, 'm7', [-1, -1, 0, 2, 1, 1]] // Dm7
  ]
  for (const [root, quality, frets] of open) addOpen(catalog, 'guitar', root, quality, frets)

  for (let root = 0; root < 12; root++) {
    addMovable(catalog, 'guitar', root, 'major', 'E shape', 4, [0, 2, 2, 1, 0, 0])
    addMovable(catalog, 'guitar', root, 'major', 'A shape', 9, [-1, 0, 2, 2, 2, 0])
    addMovable(catalog, 'guitar', root, 'minor', 'Em shape', 4, [0, 2, 2, 0, 0, 0])
    addMovable(catalog, 'guitar', root, 'minor', 'Am shape', 9, [-1, 0, 2, 2, 1, 0])
    addMovable(catalog, 'guitar', root, '7', 'E7 shape', 4, [0, 2, 0, 1, 0, 0])
    addMovable(catalog, 'guitar', root, '7', 'A7 shape', 9, [-1, 0, 2, 0, 2, 0])
  }
}

function buildUkulele(catalog: PositionVoicing[]): void {
  const open: Array<[number, PositionQuality, number[]]> = [
    [0, 'major', [0, 0, 0, 3]], // C
    [9, 'minor', [2, 0, 0, 0]], // Am
    [5, 'major', [2, 0, 1, 0]], // F
    [7, 'major', [0, 2, 3, 2]], // G
    [7, '7', [0, 2, 1, 2]], // G7
    [0, '7', [0, 0, 0, 1]], // C7
    [9, 'major', [2, 1, 0, 0]], // A
    [9, '7', [0, 1, 0, 0]], // A7
    [2, 'major', [2, 2, 2, 0]], // D
    [2, 'minor', [2, 2, 1, 0]], // Dm
    [4, 'minor', [0, 4, 3, 2]], // Em
    [4, '7', [1, 2, 0, 2]], // E7
    [10, 'major', [3, 2, 1, 1]], // Bb
    [11, 'major', [4, 3, 2, 2]], // B
    [11, 'minor', [4, 2, 2, 2]], // Bm
    [0, 'minor', [0, 3, 3, 3]], // Cm
    [5, 'minor', [1, 0, 1, 3]], // Fm
    [7, 'minor', [0, 2, 3, 1]], // Gm
    [2, '7', [2, 2, 2, 3]], // D7
    [0, 'maj7', [0, 0, 0, 2]], // Cmaj7
    [9, 'm7', [0, 0, 0, 0]], // Am7
    [5, 'maj7', [2, 4, 1, 0]], // Fmaj7
    [2, 'm7', [2, 2, 1, 3]] // Dm7
  ]
  for (const [root, quality, frets] of open) addOpen(catalog, 'ukulele', root, quality, frets)

  for (let root = 0; root < 12; root++) {
    addMovable(catalog, 'ukulele', root, 'major', 'C shape', 0, [0, 0, 0, 3])
    addMovable(catalog, 'ukulele', root, 'major', 'F shape', 5, [2, 0, 1, 0])
    addMovable(catalog, 'ukulele', root, 'major', 'A shape', 9, [2, 1, 0, 0])
    addMovable(catalog, 'ukulele', root, 'minor', 'Am shape', 9, [2, 0, 0, 0])
    addMovable(catalog, 'ukulele', root, 'minor', 'Em shape', 4, [0, 4, 3, 2])
    addMovable(catalog, 'ukulele', root, 'minor', 'Dm shape', 2, [2, 2, 1, 0])
    addMovable(catalog, 'ukulele', root, '7', 'C7 shape', 0, [0, 0, 0, 1])
    addMovable(catalog, 'ukulele', root, '7', 'A7 shape', 9, [0, 1, 0, 0])
    addMovable(catalog, 'ukulele', root, '7', 'E7 shape', 4, [1, 2, 0, 2])
    addMovable(catalog, 'ukulele', root, '7', 'G7 shape', 7, [0, 2, 1, 2])
  }
}

function buildCatalog(): PositionVoicing[] {
  const catalog: PositionVoicing[] = []
  buildGuitar(catalog)
  buildUkulele(catalog)

  const seen = new Set<string>()
  return catalog
    .filter((voicing) => {
      const key = `${voicing.instrument}|${voicing.name}|${voicing.frets.join(',')}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .sort((a, b) => {
      if (a.instrument !== b.instrument) return a.instrument.localeCompare(b.instrument)
      if (a.position !== b.position) return a.position - b.position
      if (a.root !== b.root) return a.root - b.root
      if (a.quality !== b.quality) return a.quality.localeCompare(b.quality)
      return a.shapeName.localeCompare(b.shapeName)
    })
}

export const POSITION_CATALOG: PositionVoicing[] = buildCatalog()

export interface PositionFilter {
  instrument: PositionInstrument
  position: number | 'all'
  root: number | 'all'
  quality: PositionQuality | 'all'
}

export function filterPositions(filter: PositionFilter): PositionVoicing[] {
  return POSITION_CATALOG.filter((voicing) => {
    if (voicing.instrument !== filter.instrument) return false
    if (filter.position !== 'all' && voicing.position !== filter.position) return false
    if (filter.root !== 'all' && voicing.root !== filter.root) return false
    if (filter.quality !== 'all' && voicing.quality !== filter.quality) return false
    return true
  })
}

export function toTabPositions(voicing: PositionVoicing): TabPosition[] {
  const stringCount = stringCountFor(voicing.instrument)
  return voicing.frets
    .map((fret, stringIndex) =>
      fret >= 0
        ? {
            stringIndex,
            stringNumber: stringCount - stringIndex,
            fret
          }
        : null
    )
    .filter((position): position is TabPosition => position !== null)
}

export function positionShortLabel(position: number): string {
  if (position <= 0) return 'Open'
  const suffix = position === 1 ? 'st' : position === 2 ? 'nd' : position === 3 ? 'rd' : 'th'
  return `${position}${suffix}`
}

export function positionLabel(position: number): string {
  return position <= 0 ? 'Open position' : `${positionShortLabel(position)} position`
}
