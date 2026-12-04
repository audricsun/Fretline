import type { Score, ScoreEvent } from './score'

/** The event that is currently sounding (or the last one that started). */
export function findEventAt(score: Score, time: number): ScoreEvent | null {
  let current: ScoreEvent | null = null
  for (const event of score.events) {
    if (event.startTime <= time + 0.025) current = event
    else break
  }
  return current
}

/** The first event at or after a position. Falls back to the final event. */
export function findEventIndexAtOrAfter(score: Score, time: number): number {
  if (score.events.length === 0) return 0
  for (let index = 0; index < score.events.length; index++) {
    if (score.events[index].startTime >= time - 0.035) return index
  }
  return score.events.length - 1
}

export function measureIndexAt(score: Score, time: number): number {
  if (score.measures.length === 0) return 0
  for (let index = score.measures.length - 1; index >= 0; index--) {
    if (score.measures[index].startTime <= time + 0.001) return index
  }
  return 0
}

export function measureIndexForEvent(score: Score, event: ScoreEvent | null): number {
  if (!event) return 0
  return event.measureIndex
}
