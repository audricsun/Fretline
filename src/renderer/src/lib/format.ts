import type { ScoreEvent } from './score'

export function formatTime(seconds: number, precise = false): string {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0
  const minutes = Math.floor(seconds / 60)
  const rest = seconds - minutes * 60
  if (precise) {
    return `${minutes}:${rest.toFixed(1).padStart(4, '0')}`
  }
  return `${minutes}:${Math.floor(rest).toString().padStart(2, '0')}`
}

export function eventTitle(event: ScoreEvent | null | undefined): string {
  if (!event) return '—'
  if (event.chord) return event.chord.name
  return event.noteNames[0] ?? '—'
}

export function eventDetail(event: ScoreEvent | null | undefined): string {
  if (!event) return ''
  if (event.chord) return event.chord.quality
  return 'single note'
}

export function positionLabel(event: ScoreEvent | null | undefined): string {
  if (!event || event.positions.length === 0) return ''
  if (event.positions.length === 1) {
    const position = event.positions[0]
    return position.fret === 0
      ? `open ${ordinal(position.stringNumber)} string`
      : `${ordinal(position.stringNumber)} string · fret ${position.fret}`
  }
  return event.chordShape
}

export function ordinal(value: number): string {
  if (value === 1) return '1st'
  if (value === 2) return '2nd'
  if (value === 3) return '3rd'
  return `${value}th`
}

export function notePositionList(event: ScoreEvent | null | undefined): string[] {
  if (!event) return []
  return event.positions.map((position) => {
    const string = position.stringNumber
    const fret = position.fret
    return `${string}${fret === 0 ? ' open' : ` / ${fret}`}`
  })
}

export function pluralise(count: number, singular: string, plural?: string): string {
  return `${count} ${count === 1 ? singular : (plural ?? `${singular}s`)}`
}
