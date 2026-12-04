/** A 1–5 star difficulty rating. */
export type DifficultyStars = 1 | 2 | 3 | 4 | 5

export interface DifficultyStats {
  /** Distinct note attacks (tie destinations are not new attacks). */
  noteCount: number
  /** Distinct onsets in the piece. */
  eventCount: number
  /** Onsets that sound two or more distinct pitches. */
  chordEventCount: number
  /** Sum of pitches across all chord onsets. */
  totalChordNotes: number
  /** Seconds between the first attack and the end of the final note. */
  durationSeconds: number
}

export interface DifficultyResult {
  stars: DifficultyStars
  /** 0–100 difficulty score before it is mapped to stars. */
  score: number
  notesPerMinute: number
  chordsPerMinute: number
  averageChordSize: number
  /** Share of onsets that are chords, 0–1. */
  chordShare: number
}

/**
 * Rates a piece from note density, chord density, chord size and how often
 * chords appear. Duration alone never decides the rating; it is only the
 * denominator used to turn note/chord counts into per-minute rates.
 */
export function computeDifficulty(stats: DifficultyStats): DifficultyResult {
  const minutes = Math.max(stats.durationSeconds, 1) / 60
  const notesPerMinute = stats.noteCount / minutes
  const chordsPerMinute = stats.chordEventCount / minutes
  const averageChordSize =
    stats.chordEventCount > 0 ? stats.totalChordNotes / stats.chordEventCount : 0
  const chordShare = stats.eventCount > 0 ? stats.chordEventCount / stats.eventCount : 0

  const noteComponent = 80 * clamp01(notesPerMinute / 360)
  const chordComponent = 10 * clamp01(chordsPerMinute / 100)
  const sizeComponent = 6 * clamp01((averageChordSize - 2) / 4)
  const shareComponent = 4 * clamp01(chordShare / 0.8)
  const score = Math.round(noteComponent + chordComponent + sizeComponent + shareComponent)

  return {
    stars: starsForScore(score),
    score,
    notesPerMinute: Math.round(notesPerMinute * 10) / 10,
    chordsPerMinute: Math.round(chordsPerMinute * 10) / 10,
    averageChordSize: Math.round(averageChordSize * 10) / 10,
    chordShare: Math.round(chordShare * 100) / 100
  }
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value))
}

function starsForScore(score: number): DifficultyStars {
  if (score < 20) return 1
  if (score < 40) return 2
  if (score < 60) return 3
  if (score < 80) return 4
  return 5
}
