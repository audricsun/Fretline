import type { TabPosition } from '../lib/fingering'

interface ChordDiagramProps {
  positions?: TabPosition[]
  /** Authored frets, highest string first. -1 means muted. */
  strings?: number[]
  stringCount?: number
  /** Explicit diagram base fret, e.g. a Guitar Pro chord's firstFret. */
  baseFret?: number
  barreFrets?: number[]
  size?: 'sm' | 'lg'
  mutedStrings?: boolean
  showBaseFret?: boolean
  label?: string
  tuningLabel?: string
}

const HEIGHT = 118
const LEFT = 15
const LEFT_WITHOUT_BASE_FRET = 6
const TOP = 22
const STRING_GAP = 12.4
const FRET_GAP = 15

export function ChordDiagram({
  positions,
  strings,
  stringCount,
  baseFret: explicitBaseFret,
  barreFrets,
  size = 'lg',
  mutedStrings = true,
  showBaseFret = true,
  label,
  tuningLabel
}: ChordDiagramProps): React.JSX.Element {
  const count = Math.max(4, Math.min(8, stringCount ?? positions?.length ?? 6))
  const left = showBaseFret ? LEFT : LEFT_WITHOUT_BASE_FRET
  const width = left + (count - 1) * STRING_GAP + 4
  const height = tuningLabel ? HEIGHT : 104

  const byString = new Map<number, number>()
  if (strings) {
    // Authored chords list the highest string first; diagrams draw the lowest
    // string on the left, matching TabPosition.stringIndex.
    strings.forEach((fret, index) => {
      const stringIndex = count - 1 - index
      if (stringIndex < 0 || stringIndex >= count) return
      if (fret >= 0) byString.set(stringIndex, fret)
    })
  } else {
    positions?.forEach((position) => byString.set(position.stringIndex, position.fret))
  }

  const fretted = [...byString.values()].filter((fret) => fret > 0)
  const maxFret = fretted.length ? Math.max(...fretted) : 1
  const minFret = fretted.length ? Math.min(...fretted) : 1
  let baseFret = explicitBaseFret && explicitBaseFret > 1 ? explicitBaseFret : 1
  if (explicitBaseFret === undefined && maxFret > 5) {
    baseFret = Math.max(1, minFret)
    while (maxFret > baseFret + 4) baseFret++
  }
  if (maxFret > baseFret + 4) baseFret = Math.max(1, maxFret - 4)

  const dotFor = (fret: number): number => TOP + (fret - baseFret + 0.5) * FRET_GAP
  const usable = (fret: number): boolean => fret >= baseFret && fret <= baseFret + 4

  const barres = (() => {
    const authored = (barreFrets ?? [])
      .filter((fret) => usable(fret))
      .map((fret) => {
        const indices = [...byString.entries()]
          .filter(([, value]) => value === fret)
          .map(([stringIndex]) => stringIndex)
          .sort((a, b) => a - b)
        if (indices.length < 2) return null
        return { fret, from: indices[0], to: indices[indices.length - 1] }
      })
      .filter((barre): barre is { fret: number; from: number; to: number } => barre !== null)
    if (authored.length > 0) return authored

    const barreStrings = [...byString.entries()]
      .filter(([, fret]) => fret === minFret)
      .map(([stringIndex]) => stringIndex)
      .sort((a, b) => a - b)
    const hasBarre =
      minFret > 0 &&
      barreStrings.length >= 2 &&
      barreStrings[barreStrings.length - 1] - barreStrings[0] >= 3
    return hasBarre
      ? [{ fret: minFret, from: barreStrings[0], to: barreStrings[barreStrings.length - 1] }]
      : []
  })()

  const isOnBarre = (stringIndex: number, fret: number): boolean =>
    barres.some(
      (barre) => barre.fret === fret && stringIndex >= barre.from && stringIndex <= barre.to
    )

  return (
    <svg
      className={`chord-diagram chord-diagram--${size}`}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label ?? 'Guitar chord diagram'}
    >
      {label ? <title>{label}</title> : null}
      <g className="chord-diagram__grid">
        {Array.from({ length: count }, (_, index) => {
          const x = left + index * STRING_GAP
          return (
            <line
              key={`string-${index}`}
              x1={x}
              x2={x}
              y1={TOP}
              y2={TOP + FRET_GAP * 5}
              className="chord-diagram__string"
            />
          )
        })}
        {Array.from({ length: 6 }, (_, index) => {
          const y = TOP + index * FRET_GAP
          const isNut = baseFret === 1 && index === 0
          return (
            <line
              key={`fret-${index}`}
              x1={left}
              x2={left + STRING_GAP * (count - 1)}
              y1={y}
              y2={y}
              className={isNut ? 'chord-diagram__nut' : 'chord-diagram__fret'}
            />
          )
        })}
      </g>

      {showBaseFret && baseFret > 1 ? (
        <text
          x={left - 6}
          y={TOP + FRET_GAP * 0.5 + 3}
          textAnchor="end"
          className="chord-diagram__base"
        >
          {baseFret}fr
        </text>
      ) : null}

      {barres.map((barre) => (
        <rect
          key={`barre-${barre.fret}`}
          className="chord-diagram__barre"
          x={left + barre.from * STRING_GAP - 6}
          y={dotFor(barre.fret) - 4.6}
          width={(barre.to - barre.from) * STRING_GAP + 12}
          height={9.2}
          rx={4.6}
        />
      ))}

      {Array.from({ length: count }, (_, stringIndex) => {
        const fret = byString.get(stringIndex)
        const x = left + stringIndex * STRING_GAP
        if (fret === undefined) {
          if (!mutedStrings) return null
          return (
            <g key={`mute-${stringIndex}`} className="chord-diagram__mute">
              <line x1={x - 3.5} x2={x + 3.5} y1={TOP - 12} y2={TOP - 5} />
              <line x1={x - 3.5} x2={x + 3.5} y1={TOP - 5} y2={TOP - 12} />
            </g>
          )
        }
        if (fret === 0) {
          return (
            <circle
              key={`open-${stringIndex}`}
              cx={x}
              cy={TOP - 9}
              r={4}
              className="chord-diagram__open"
            />
          )
        }
        if (!usable(fret)) return null
        if (isOnBarre(stringIndex, fret)) return null
        return (
          <g key={`dot-${stringIndex}`} className="chord-diagram__dot-group">
            <circle cx={x} cy={dotFor(fret)} r={5.1} className="chord-diagram__dot" />
            <circle
              cx={x - 1.4}
              cy={dotFor(fret) - 1.6}
              r={1.15}
              className="chord-diagram__dot-shine"
            />
          </g>
        )
      })}

      {tuningLabel ? (
        <text x={width / 2} y={height - 4} textAnchor="middle" className="chord-diagram__tuning">
          {tuningLabel}
        </text>
      ) : null}
    </svg>
  )
}
