import { useCallback, useEffect, useRef, useState } from 'react'
import { GuitarListener, pcOf, type ListenerStatus, type PitchReading } from '../lib/listener'
import type { ScoreEvent } from '../lib/score'

export interface FollowHint {
  heard: string
  expected: string
}

export interface FollowState {
  status: ListenerStatus
  message: string | null
  level: number
  detected: PitchReading | null
  hold: number
  misses: number
  hint: FollowHint | null
  matchedAt: number
}

const INITIAL_STATE: FollowState = {
  status: 'idle',
  message: null,
  level: 0,
  detected: null,
  hold: 0,
  misses: 0,
  hint: null,
  matchedAt: 0
}

interface FollowOptions {
  enabled: boolean
  target: ScoreEvent | null
  onAdvance: () => void
}

function expectedLabel(target: ScoreEvent): string {
  if (target.chord) return target.chord.name
  return target.noteNames.join(' / ')
}

function normaliseLevel(level: number): number {
  if (level <= 1e-7) return 0
  const db = 20 * Math.log10(level)
  return Math.max(0, Math.min(1, (db + 58) / 40))
}

export function useFollowMode({ enabled, target, onAdvance }: FollowOptions) {
  const [state, setState] = useState<FollowState>(INITIAL_STATE)
  const targetRef = useRef<ScoreEvent | null>(target)
  const onAdvanceRef = useRef(onAdvance)
  const holdRef = useRef(0)
  const chordFramesRef = useRef(0)
  const recentRef = useRef(new Map<number, number>())
  const lastWrongRef = useRef<number | null>(null)
  const suppressUntilRef = useRef(0)
  const lastLevelUpdateRef = useRef(0)
  const listenerRef = useRef<GuitarListener | null>(null)

  targetRef.current = target
  onAdvanceRef.current = onAdvance

  const suppress = useCallback((milliseconds: number) => {
    suppressUntilRef.current = Math.max(suppressUntilRef.current, performance.now() + milliseconds)
  }, [])

  useEffect(() => {
    holdRef.current = 0
    chordFramesRef.current = 0
    recentRef.current.clear()
    lastWrongRef.current = null
    suppressUntilRef.current = performance.now() + 280
    setState((previous) => ({
      ...previous,
      hold: 0,
      hint: null,
      matchedAt: 0
    }))
  }, [target?.id])

  useEffect(() => {
    if (!enabled) {
      listenerRef.current?.stop()
      listenerRef.current = null
      setState(INITIAL_STATE)
      return
    }

    const handleReading = (reading: PitchReading | null): void => {
      const now = performance.now()
      const currentTarget = targetRef.current

      if (!reading) {
        holdRef.current = 0
        chordFramesRef.current = 0
        setState((previous) =>
          previous.detected === null && previous.hold === 0
            ? previous
            : { ...previous, detected: null, hold: 0 }
        )
        return
      }

      const chord = pcOf(reading.midi)
      recentRef.current.set(chord, now)
      for (const [pc, timestamp] of recentRef.current) {
        if (now - timestamp > 1400) recentRef.current.delete(pc)
      }

      if (!currentTarget) {
        setState((previous) => ({ ...previous, detected: reading }))
        return
      }

      const expectedPcs = new Set(currentTarget.midiNotes.map((midi) => pcOf(midi)))
      const isChord = currentTarget.midiNotes.length > 1
      const inTarget = expectedPcs.has(chord)

      if (now < suppressUntilRef.current) {
        setState((previous) => ({ ...previous, detected: reading }))
        return
      }

      if (inTarget) {
        holdRef.current += 1
        chordFramesRef.current += 1
        lastWrongRef.current = null
      } else {
        holdRef.current = 0
        chordFramesRef.current = 0
        if (reading.clarity > 0.65 && reading.midi !== lastWrongRef.current) {
          lastWrongRef.current = reading.midi
          setState((previous) => ({
            ...previous,
            misses: previous.misses + 1,
            hint: { heard: reading.noteName, expected: expectedLabel(currentTarget) }
          }))
        }
      }

      const recentTargetPcs = Array.from(expectedPcs).filter((pc) => {
        const seenAt = recentRef.current.get(pc)
        return seenAt !== undefined && now - seenAt < 1400
      }).length

      const ready =
        (isChord &&
          ((recentTargetPcs >= Math.min(2, expectedPcs.size) && chordFramesRef.current >= 2) ||
            chordFramesRef.current >= 10)) ||
        (!isChord && holdRef.current >= 2)

      if (ready) {
        suppressUntilRef.current = now + 360
        holdRef.current = 0
        chordFramesRef.current = 0
        recentRef.current.clear()
        lastWrongRef.current = null
        setState((previous) => ({
          ...previous,
          detected: reading,
          hold: 0,
          hint: null,
          matchedAt: Date.now()
        }))
        onAdvanceRef.current()
        return
      }

      setState((previous) => ({
        ...previous,
        detected: reading,
        hold: Math.min(10, isChord ? chordFramesRef.current : holdRef.current)
      }))
    }

    const listener = new GuitarListener({
      onReading: handleReading,
      onLevel: (level) => {
        const now = performance.now()
        if (now - lastLevelUpdateRef.current < 70) return
        lastLevelUpdateRef.current = now
        const normalised = normaliseLevel(level)
        setState((previous) =>
          Math.abs(previous.level - normalised) < 0.015
            ? previous
            : { ...previous, level: normalised }
        )
      },
      onStatus: (status, message) => {
        setState((previous) => ({ ...previous, status, message: message ?? null }))
      }
    })

    listenerRef.current = listener
    void listener.start()

    return () => {
      listener.stop()
      listenerRef.current = null
    }
  }, [enabled])

  return { ...state, suppress }
}
