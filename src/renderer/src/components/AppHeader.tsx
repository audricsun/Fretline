import {
  FileMusic,
  Headphones,
  Heart,
  Library,
  Palette,
  Radio,
  RotateCcw
} from 'lucide-react'
import type { LibraryEntry } from '../../../shared/types'
import { SOUND_LABELS, type SoundName } from '../lib/sample-maps'
import { THEME_LABELS, THEME_NAMES, type ThemeName } from '../lib/theme'
import type { Score } from '../lib/score'
import { StarRating } from './StarRating'

interface AppHeaderProps {
  entry: LibraryEntry | null
  liked: boolean
  onToggleFavorite: () => void
  score: Score | null
  isPlaying: boolean
  listenMode: boolean
  instrument: SoundName
  theme: ThemeName
  arrangement: 'full' | 'line'
  keyValue: string
  sourceKeyLabel: string
  settingsDirty: boolean
  onKeyChange: (value: string) => void
  onInstrumentChange: (instrument: SoundName) => void
  onThemeChange: (theme: ThemeName) => void
  onToggleArrangement: () => void
  onOctaveChange: (octaveShift: number) => void
  onResetSettings: () => void
  onOpenLibrary: () => void
}

const OCTAVE_OPTIONS = [0, -1, -2, -3, -4]
const MAJOR_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
const MINOR_KEYS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']

export function AppHeader({
  entry,
  liked,
  onToggleFavorite,
  score,
  isPlaying,
  listenMode,
  instrument,
  theme,
  arrangement,
  keyValue,
  sourceKeyLabel,
  settingsDirty,
  onKeyChange,
  onInstrumentChange,
  onThemeChange,
  onToggleArrangement,
  onOctaveChange,
  onResetSettings,
  onOpenLibrary
}: AppHeaderProps): React.JSX.Element {
  const bpm = score?.bpm ?? entry?.bpm
  const key = score?.key.label ?? entry?.key
  const meter = score ? `${score.timeSignature[0]}/${score.timeSignature[1]}` : entry?.timeSignature

  return (
    <header className="app-header">
      <div className="app-header__main">
        <div className="app-header__title-row">
          <h1>{entry?.title ?? 'Fretline'}</h1>
          {entry ? (
            <button
              type="button"
              className={`title-like ${liked ? 'is-liked' : ''}`}
              onClick={onToggleFavorite}
              aria-pressed={liked}
              aria-label={liked ? `Remove ${entry.title} from liked tracks` : `Add ${entry.title} to liked tracks`}
              title={liked ? 'Remove from liked' : 'Add to liked'}
            >
              <Heart size={17} strokeWidth={1.9} fill={liked ? 'currentColor' : 'none'} />
            </button>
          ) : null}
        </div>
        {!entry || entry.description ? (
          <p className="app-header__description">
            {entry?.description ??
              'A calm place to read, hear and play. Pick a study and let the notation wait for you.'}
          </p>
        ) : null}
        <div className="meta-chips">
          {entry?.difficultyStars ? (
            <span className="chip chip--stars">
              <StarRating stars={entry.difficultyStars} size={11} />
            </span>
          ) : null}
          {bpm ? (
            <span className="chip">
              <span className="chip__dot" /> {Math.round(bpm)} BPM
            </span>
          ) : null}
          {score ? (
            <select
              className="key-select"
              value={keyValue}
              onChange={(event) => onKeyChange(event.target.value)}
              title="Play the piece in another key"
              aria-label="Playback key"
            >
              <option value="original">Original · {sourceKeyLabel}</option>
              <optgroup label="Major">
                {MAJOR_KEYS.map((name) => (
                  <option key={`major-${name}`} value={`${name}|major`}>
                    {name} major
                  </option>
                ))}
              </optgroup>
              <optgroup label="Minor">
                {MINOR_KEYS.map((name) => (
                  <option key={`minor-${name}`} value={`${name}|minor`}>
                    {name} minor
                  </option>
                ))}
              </optgroup>
            </select>
          ) : key ? (
            <span className="chip">{key}</span>
          ) : null}
          {meter ? <span className="chip">{meter}</span> : null}
          {score ? (
            <select
              className="key-select octave-select"
              value={score.octaveShift}
              onChange={(event) => onOctaveChange(Number(event.target.value))}
              title="Shift the arrangement register — the tab is re-fingered"
              aria-label="Octave"
            >
              {OCTAVE_OPTIONS.map((value) => (
                <option key={value} value={value}>
                  Octave {value > 0 ? '+' : ''}
                  {value}
                </option>
              ))}
            </select>
          ) : null}
          {score ? (
            <button
              type="button"
              className="chip chip--arranged chip--button"
              onClick={onToggleArrangement}
              title="Arrangement: single-note guitar line / full piano-derived arrangement"
            >
              {arrangement === 'line' ? 'Line' : 'Full'}
            </button>
          ) : null}
          {score && settingsDirty ? (
            <button
              type="button"
              className="chip chip--button chip--reset"
              onClick={onResetSettings}
              title="Forget the saved key and octave for this piece"
            >
              <RotateCcw size={10} />
              Reset key &amp; octave
            </button>
          ) : null}
          {score ? <span className="chip">{score.noteCount} notes</span> : null}
          {score?.capo ? <span className="chip">Capo {score.capo}</span> : null}
          {entry?.format === 'guitarPro' ? (
            <span className="chip chip--import">
              <FileMusic size={11} /> Guitar Pro
            </span>
          ) : null}
          {listenMode ? (
            <span className="chip chip--live">
              <Radio size={11} /> Following you
            </span>
          ) : null}
          {isPlaying ? (
            <span className="chip chip--live">
              <Headphones size={11} /> Playing
            </span>
          ) : null}
        </div>
      </div>

      <div className="app-header__aside">
        <div className="header-tools">
          <button
            type="button"
            className="library-button"
            onClick={onOpenLibrary}
            title="Open the music library"
          >
            <Library size={14} />
            <span>Library</span>
            <kbd>/</kbd>
          </button>
          <label className="theme-control" title="Interface theme">
            <Palette size={13} />
            <select
              className="theme-select"
              value={theme}
              onChange={(event) => onThemeChange(event.target.value as ThemeName)}
              aria-label="Interface theme"
            >
              {THEME_NAMES.map((name) => (
                <option key={name} value={name}>
                  {THEME_LABELS[name]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="sound-switch">
          <span className="mini-label">Sound</span>
          <select
            className="sound-select"
            value={instrument}
            onChange={(event) => onInstrumentChange(event.target.value as SoundName)}
            aria-label="Playback sound"
            title="Playback sound"
          >
            {(Object.keys(SOUND_LABELS) as SoundName[]).map((name) => (
              <option key={name} value={name}>
                {SOUND_LABELS[name]}
              </option>
            ))}
          </select>
        </div>
      </div>
    </header>
  )
}
