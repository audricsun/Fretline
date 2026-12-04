import {
  Accidental,
  Beam,
  Dot,
  Formatter,
  GhostNote,
  Renderer,
  Stave,
  StaveConnector,
  StaveNote,
  TabNote,
  TabStave,
  Voice,
  type StemmableNote
} from 'vexflow'
import type { Score, ScoreEvent, ScoreMeasure } from './score'
import { spellPitch } from './theory'

const INK = '#33281c'
const INK_SOFT = '#5b4a38'
const LINE = 'rgba(74, 58, 40, 0.58)'
const TAB_INK = '#3d3023'

const NOTE_TOKENS = [
  { units: 16, duration: 'w' },
  { units: 12, duration: 'hd' },
  { units: 8, duration: 'h' },
  { units: 6, duration: 'qd' },
  { units: 4, duration: 'q' },
  { units: 3, duration: '8d' },
  { units: 2, duration: '8' },
  { units: 1, duration: '16' }
] as const

interface Token {
  units: number
  duration: string
  dots: number
}

interface VoiceItem {
  event: ScoreEvent | null
  token: Token
}

export interface MeasureGeometry {
  index: number
  sourceIndex: number
  x: number
  y: number
  width: number
  height: number
  systemIndex: number
  startTime: number
  endTime: number
}

export interface EventGeometry {
  eventId: string
  index: number
  x: number
  tabX: number
  staffYs: number[]
  tabYs: number[]
  staffTop: number
  tabTop: number
  yTop: number
  yBottom: number
  measureIndex: number
  startTime: number
  endTime: number
}

export interface ScoreLayout {
  width: number
  height: number
  systemCount: number
  systemHeight: number
  measureWidth: number
  measures: MeasureGeometry[]
  events: Record<string, EventGeometry>
}

export interface RenderOptions {
  width: number
  tabTextScale?: number
  activeEventId?: string | null
  targetEventId?: string | null
}

function toToken(units: number): Token {
  for (const candidate of NOTE_TOKENS) {
    if (candidate.units <= units) {
      return {
        units: candidate.units,
        duration: candidate.duration,
        dots: candidate.duration.includes('d') ? 1 : 0
      }
    }
  }
  return { units: 1, duration: '16', dots: 0 }
}

function buildVoiceItems(measure: ScoreMeasure, score: Score): VoiceItem[] {
  const totalUnits = Math.max(1, Math.round((measure.endTick - measure.startTick) / score.grid))
  const byOffset = new Map<number, ScoreEvent>()
  for (const event of measure.events) {
    const offset = Math.round((event.startTick - measure.startTick) / score.grid)
    if (offset >= 0 && offset < totalUnits) byOffset.set(offset, event)
  }
  const eventOffsets = Array.from(byOffset.keys()).sort((a, b) => a - b)

  const items: VoiceItem[] = []
  let position = 0
  while (position < totalUnits) {
    const event = byOffset.get(position)
    const nextOffset = eventOffsets.find((offset) => offset > position) ?? totalUnits

    if (event) {
      const desired = Math.max(1, Math.round(event.durationTicks / score.grid))
      const available = Math.min(nextOffset - position, totalUnits - position)
      const units = Math.max(1, Math.min(desired, available))
      const token = toToken(units)
      items.push({ event, token })
      position += token.units
    } else {
      const gap = nextOffset - position
      const token = toToken(gap)
      items.push({ event: null, token })
      position += token.units
    }
  }

  return items
}

function addDot(note: StaveNote | TabNote): void {
  Dot.buildAndAttach([note], { all: note instanceof StaveNote })
}

export function renderScore(container: HTMLDivElement, score: Score, options: RenderOptions): ScoreLayout {
  container.innerHTML = ''
  const width = Math.max(560, options.width)
  const tabTextScale = Math.max(0.7, Math.min(2, options.tabTextScale ?? 1))
  const tabFont = `${(10 * tabTextScale).toFixed(1)}pt Arial, sans-serif`
  const stringCount = Math.max(4, Math.min(6, score.stringCount ?? 6))
  const leftPad = 54
  const rightPad = 26
  const available = Math.max(240, width - leftPad - rightPad)

  const densestMeasure = score.measures.reduce(
    (maximum, measure) => Math.max(maximum, measure.events.length),
    0
  )
  const targetMeasureWidth = densestMeasure > 10 ? 360 : densestMeasure > 7 ? 310 : 280
  const measuresPerSystem = Math.max(1, Math.min(5, Math.ceil(available / targetMeasureWidth)))
  const measureWidth = available / measuresPerSystem

  const systemHeight = 280
  const firstSystemTop = 22
  const systemCount = Math.ceil(score.measures.length / measuresPerSystem)
  const height = firstSystemTop + systemCount * systemHeight + 24

  const renderer = new Renderer(container, Renderer.Backends.SVG)
  renderer.resize(width, height)
  const context = renderer.getContext()
  const svg = container.querySelector('svg')
  if (svg) {
    svg.setAttribute('class', 'score-svg')
    svg.setAttribute('role', 'img')
    svg.setAttribute('aria-label', 'Guitar staff and tablature')
  }

  const measureGeometries: MeasureGeometry[] = []
  const eventGeometries: Record<string, EventGeometry> = {}

  const systems = Array.from({ length: systemCount }, (_, systemIndex) =>
    score.measures.slice(systemIndex * measuresPerSystem, (systemIndex + 1) * measuresPerSystem)
  )

  systems.forEach((systemMeasures, systemIndex) => {
    const systemTop = firstSystemTop + systemIndex * systemHeight
    const staveY = systemTop + 62
    const tabY = systemTop + 180
    const systemLeft = leftPad

    systemMeasures.forEach((measure, slot) => {
      const x = systemLeft + slot * measureWidth
      const staveWidth = measureWidth - 10
      const isSystemStart = slot === 0
      const isSystemEnd = slot === systemMeasures.length - 1

      const staffStave = new Stave(x, staveY, staveWidth)
      staffStave.setContext(context)
      if (isSystemStart) {
        // Guitar music is written an octave above its sounding pitch.
        staffStave.addClef('treble', 'default', '8vb')
        staffStave.addKeySignature(score.key.majorKey)
      }
      if (isSystemStart || measure.showTimeSignature) {
        staffStave.addTimeSignature(`${measure.timeSignature[0]}/${measure.timeSignature[1]}`)
      }

      const tabStave = new TabStave(x, tabY, staveWidth, { num_lines: stringCount })
      tabStave.setContext(context)
      if (isSystemStart) tabStave.addClef('tab')

      // Align the two staves so every staff note sits directly above its tab note.
      Stave.formatBegModifiers([staffStave, tabStave])

      // Stave lines sit slightly lighter than the notes.
      context.setStrokeStyle(LINE)
      context.setFillStyle(INK_SOFT)
      staffStave.draw()
      tabStave.draw()

      if (isSystemStart) {
        new StaveConnector(staffStave, tabStave).setType('brace').setContext(context).draw()
        new StaveConnector(staffStave, tabStave).setType('singleLeft').setContext(context).draw()
      }
      if (isSystemEnd) {
        new StaveConnector(staffStave, tabStave).setType('singleRight').setContext(context).draw()
      }

      const items = buildVoiceItems(measure, score)
      const staffNotes: StaveNote[] = []
      const tabNotes: (TabNote | GhostNote)[] = []
      const eventStaffMap = new Map<string, StaveNote>()
      const eventTabMap = new Map<string, TabNote>()

      for (const item of items) {
        const { token, event } = item

        if (event) {
          const keys = event.midiNotes.map((midi) => spellPitch(midi + 12, score.key).vexKey)
          const staffNote = new StaveNote({
            keys,
            duration: token.duration,
            auto_stem: true
          })
          if (token.dots > 0) addDot(staffNote)
          staffNote.setContext(context)
          staffNotes.push(staffNote)
          eventStaffMap.set(event.id, staffNote)

          if (event.positions.length > 0) {
            const tabNote = new TabNote({
              positions: event.positions.map((position) => ({
                str: stringCount - position.stringIndex,
                fret: position.fret
              })),
              duration: token.duration
            })
            tabNote.render_options.font = tabFont
            if (token.dots > 0) addDot(tabNote)
            tabNotes.push(tabNote)
            eventTabMap.set(event.id, tabNote)
          } else {
            tabNotes.push(new GhostNote({ duration: token.duration }))
          }
        } else {
          const rest = new StaveNote({
            keys: ['b/4'],
            duration: `${token.duration}r`
          })
          if (token.dots > 0) addDot(rest)
          rest.setContext(context)
          staffNotes.push(rest)

          tabNotes.push(new GhostNote({ duration: token.duration }))
        }
      }

      const staffVoice = new Voice({
        num_beats: measure.timeSignature[0],
        beat_value: measure.timeSignature[1]
      }).setMode(Voice.Mode.SOFT)
      const tabVoice = new Voice({
        num_beats: measure.timeSignature[0],
        beat_value: measure.timeSignature[1]
      }).setMode(Voice.Mode.SOFT)
      staffVoice.addTickables(staffNotes)
      tabVoice.addTickables(tabNotes)
      Accidental.applyAccidentals([staffVoice], score.key.majorKey)

      const beams: Beam[] = []
      try {
        beams.push(...Beam.generateBeams(staffNotes.filter((note) => !note.isRest())))
      } catch {
        // Beaming is decorative; never let it stop the score from rendering.
      }

      const formatter = new Formatter()
      try {
        formatter
          .joinVoices([staffVoice])
          .joinVoices([tabVoice])
          .formatToStave([staffVoice, tabVoice], staffStave, { align_rests: true })
      } catch {
        formatter.joinVoices([staffVoice]).formatToStave([staffVoice], staffStave)
        formatter.joinVoices([tabVoice]).formatToStave([tabVoice], tabStave)
      }

      context.setFillStyle(INK)
      context.setStrokeStyle(INK)
      staffVoice.draw(context, staffStave)

      context.setFillStyle(TAB_INK)
      context.setStrokeStyle(TAB_INK)
      tabVoice.draw(context, tabStave)

      beams.forEach((beam) => {
        context.setFillStyle(INK)
        context.setStrokeStyle(INK)
        beam.setContext(context).draw()
      })

      const staffTop = staffStave.getYForLine(0)
      const staffBottom = staffStave.getYForLine(4)
      const tabTop = tabStave.getYForLine(0)
      const tabBottom = tabStave.getYForLine(stringCount - 1)

      measureGeometries.push({
        index: measure.index,
        sourceIndex: measure.sourceIndex,
        x,
        y: systemTop,
        width: measureWidth - 10,
        height: systemHeight - 18,
        systemIndex,
        startTime: measure.startTime,
        endTime: measure.endTime
      })

      for (const event of measure.events) {
        const staffNote = eventStaffMap.get(event.id)
        if (!staffNote) continue
        const tabNote = eventTabMap.get(event.id)
        const staffYs = staffNote.getYs()
        const tabYs = tabNote ? tabNote.getYs() : []
        const xCenter = staffNote.getAbsoluteX() + staffNote.getWidth() / 2
        const tabX = tabNote ? tabNote.getAbsoluteX() + tabNote.getWidth() / 2 : xCenter
        eventGeometries[event.id] = {
          eventId: event.id,
          index: event.index,
          x: xCenter,
          tabX,
          staffYs,
          tabYs,
          staffTop,
          tabTop,
          yTop: Math.min(staffTop, ...staffYs) - 18,
          yBottom: Math.max(tabBottom, ...tabYs) + 10,
          measureIndex: measure.index,
          startTime: event.startTime,
          endTime: event.endTime
        }
      }
    })
  })

  return {
    width,
    height,
    systemCount,
    systemHeight,
    measureWidth,
    measures: measureGeometries,
    events: eventGeometries
  }
}
