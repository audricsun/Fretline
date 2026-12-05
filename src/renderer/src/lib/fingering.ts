export const GUITAR_TUNING = [40, 45, 50, 55, 59, 64] // bottom tab line -> top tab line
export const UKULELE_TUNING = [67, 60, 64, 69] // G C E A, bottom tab line -> top tab line
export const OPEN_STRINGS = GUITAR_TUNING
export const STRING_LABELS = ['E', 'A', 'D', 'G', 'B', 'e']
export const MAX_FRET = 17

export interface FingeringOptions {
  /** Open-string MIDI notes, ordered from the bottom tab line to the top. */
  tuning?: number[]
  maxFret?: number
}

export interface TabPosition {
  /** 0 = bottom tab line, count - 1 = top tab line. */
  stringIndex: number
  /** Standard instrument string number, count at the bottom and 1 at the top. */
  stringNumber: number
  fret: number
}

export interface FingeringResult {
  positions: TabPosition[]
  handCenter: number
  /** pitches that had to be dropped because they could not fit on six strings */
  dropped: number[]
  score: number
}

interface Candidate extends TabPosition {
  cost?: number
}

function candidatesFor(midi: number, tuning: number[], maxFret: number): Candidate[] {
  const result: Candidate[] = []
  for (let stringIndex = 0; stringIndex < tuning.length; stringIndex++) {
    const fret = midi - tuning[stringIndex]
    if (fret >= 0 && fret <= maxFret) {
      result.push({
        stringIndex,
        stringNumber: tuning.length - stringIndex,
        fret
      })
    }
  }
  return result
}

function baseCost(fret: number, handCenter: number, stringIndex: number): number {
  let cost = fret * 0.32
  cost += Math.abs(fret - handCenter) * 0.85
  if (fret === 0) cost -= 0.55
  if (fret > 12) cost += 7
  else if (fret > 9) cost += 2.2
  // Slightly favour the middle strings; the outer strings ring very differently.
  if (stringIndex === 0 || stringIndex === 5) cost += 0.15
  return cost
}

function assignChord(
  pitches: number[],
  handCenter: number,
  tuning: number[],
  fretLimit: number
): FingeringResult | null {
  const sorted = [...pitches].sort((a, b) => a - b)
  if (sorted.length === 0) return null
  if (sorted.length === 1) {
    const candidates = candidatesFor(sorted[0], tuning, fretLimit)
      .map((candidate) => ({
        ...candidate,
        cost: baseCost(candidate.fret, handCenter, candidate.stringIndex)
      }))
      .sort((a, b) => a.cost - b.cost)
    const chosen = candidates[0]
    if (!chosen) return null
    const hand = chosen.fret > 0 ? handCenter * 0.35 + chosen.fret * 0.65 : handCenter
    return {
      positions: [
        {
          stringIndex: chosen.stringIndex,
          stringNumber: chosen.stringNumber,
          fret: chosen.fret
        }
      ],
      handCenter: hand,
      dropped: [],
      score: chosen.cost
    }
  }

  let bestPositions: Candidate[] | null = null
  let bestScore = Infinity

  const used = new Set<number>()
  const chosen: Candidate[] = []

  const walk = (
    noteIndex: number,
    previousString: number,
    minFret: number,
    maxFret: number,
    running: number
  ): void => {
    if (running >= bestScore) return
    if (noteIndex === sorted.length) {
      const span = maxFret >= minFret ? maxFret - minFret : 0
      const spanPenalty = Math.max(0, span - 4) * 9
      const openBonus = chosen.filter((c) => c.fret === 0).length * -0.35
      const total = running + spanPenalty + openBonus
      if (total < bestScore) {
        bestScore = total
        bestPositions = chosen.map((c) => ({ ...c }))
      }
      return
    }

    const candidates = candidatesFor(sorted[noteIndex], tuning, fretLimit)
      .filter(
        (candidate) => candidate.stringIndex > previousString && !used.has(candidate.stringIndex)
      )
      .sort(
        (a, b) =>
          baseCost(a.fret, handCenter, a.stringIndex) - baseCost(b.fret, handCenter, b.stringIndex)
      )

    for (const candidate of candidates) {
      used.add(candidate.stringIndex)
      chosen.push(candidate)
      const nextMin = candidate.fret > 0 ? Math.min(minFret, candidate.fret) : minFret
      const nextMax = candidate.fret > 0 ? Math.max(maxFret, candidate.fret) : maxFret
      walk(
        noteIndex + 1,
        candidate.stringIndex,
        nextMin,
        nextMax,
        running + baseCost(candidate.fret, handCenter, candidate.stringIndex)
      )
      chosen.pop()
      used.delete(candidate.stringIndex)
    }
  }

  walk(0, -1, Infinity, -Infinity, 0)

  const solved = bestPositions as Candidate[] | null
  if (!solved) return null
  const fretted = solved.filter((p) => p.fret > 0).map((p) => p.fret)
  const average = fretted.length
    ? fretted.reduce((sum, fret) => sum + fret, 0) / fretted.length
    : handCenter
  return {
    positions: solved.map((p) => ({
      stringIndex: p.stringIndex,
      stringNumber: p.stringNumber,
      fret: p.fret
    })),
    handCenter: handCenter * 0.3 + average * 0.7,
    dropped: [],
    score: bestScore
  }
}

/**
 * Assigns pitches to strings/frets. Handles monophonic lines and chords.
 * When a voicing cannot fit, the highest pitches are dropped until it does.
 */
export function assignFingering(
  pitches: number[],
  previousHandCenter = 3,
  options: FingeringOptions = {}
): FingeringResult {
  const tuning = options.tuning ?? GUITAR_TUNING
  const maxFret = options.maxFret ?? MAX_FRET
  const unique = Array.from(new Set(pitches)).sort((a, b) => a - b)
  let attempt = unique
  const dropped: number[] = []

  while (attempt.length > 0) {
    const result = assignChord(attempt, previousHandCenter, tuning, maxFret)
    if (result) {
      result.dropped = dropped
      return result
    }
    const removed = attempt[attempt.length - 1]
    dropped.push(removed)
    attempt = attempt.slice(0, -1)
  }

  return {
    positions: [],
    handCenter: previousHandCenter,
    dropped,
    score: Infinity
  }
}

export function formatChordShape(positions: TabPosition[], stringCount = 6): string {
  if (positions.length < 2) return ''
  const byString = new Map<number, number>()
  positions.forEach((position) => byString.set(position.stringIndex, position.fret))
  const cells: string[] = []
  for (let stringIndex = 0; stringIndex < stringCount; stringIndex++) {
    const fret = byString.get(stringIndex)
    cells.push(fret === undefined ? 'x' : String(fret))
  }
  return cells.join(' ')
}

export function highestFret(positions: TabPosition[]): number {
  return positions.reduce((max, position) => Math.max(max, position.fret), 0)
}

export function lowestFret(positions: TabPosition[]): number {
  const fretted = positions.filter((position) => position.fret > 0)
  if (!fretted.length) return 0
  return fretted.reduce((min, position) => Math.min(min, position.fret), Infinity)
}
