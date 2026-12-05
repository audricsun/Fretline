import { useEffect, useRef } from 'react'
import {
  BarChart3,
  Download,
  FileMusic,
  FolderCog,
  FolderOpen,
  Headphones,
  Heart,
  Library,
  MapPin,
  Music2,
  Radio,
  RefreshCw,
  RotateCcw,
  Settings,
  X
} from 'lucide-react'
import type { LibraryEntry, MidiFolderInfo } from '../../../shared/types'
import { SOUND_LABELS, type SoundName } from '../lib/sample-maps'
import { THEME_LABELS, THEME_NAMES, type ThemeName } from '../lib/theme'
import { TUNING_NAME_LABELS, TUNING_NAME_STYLES, type TuningNameStyle } from '../lib/theory'
import { positionShortLabel } from '../lib/positions'
import type { Score } from '../lib/score'
import { useAppInfo } from '../hooks/useAppInfo'
import type { useUpdater } from '../hooks/useUpdater'
import { desktop } from '../lib/desktop'
import { StarRating } from './StarRating'

export interface LibraryStats {
  total: number
  demos: number
  folderTracks: number
  imported: number
  midi: number
  guitarPro: number
  favorites: number
  notes: number
}

interface AppHeaderProps {
  entry: LibraryEntry | null
  liked: boolean
  onToggleFavorite: () => void
  score: Score | null
  isPlaying: boolean
  listenMode: boolean
  activePosition: number
  instrument: SoundName
  theme: ThemeName
  tuningNames: TuningNameStyle
  arrangement: 'full' | 'line'
  keyValue: string
  sourceKeyLabel: string
  settingsDirty: boolean
  settingsOpen: boolean
  folderInfo: MidiFolderInfo | null
  syncingFolder: boolean
  libraryStats: LibraryStats
  updater: ReturnType<typeof useUpdater>
  onKeyChange: (value: string) => void
  onInstrumentChange: (instrument: SoundName) => void
  onThemeChange: (theme: ThemeName) => void
  onTuningNamesChange: (style: TuningNameStyle) => void
  onToggleArrangement: () => void
  onOctaveChange: (octaveShift: number) => void
  onResetSettings: () => void
  onOpenLibrary: () => void
  onOpenPositions: () => void
  onToggleSettings: () => void
  onCloseSettings: () => void
  onChooseFolder: () => void
  onRescanFolders: () => void
  onOpenFolder: () => void
}

const OCTAVE_OPTIONS = [0, -1, -2, -3, -4]
const MAJOR_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
const MINOR_KEYS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']
const TUNING_NAME_TITLES: Record<TuningNameStyle, string> = {
  auto: 'Follow the score key signature',
  sharps: 'Spell tuning notes with sharps (D♯ G♯ C♯ …)',
  flats: 'Spell tuning notes with flats (E♭ A♭ D♭ …)'
}

export function AppHeader({
  entry,
  liked,
  onToggleFavorite,
  score,
  isPlaying,
  listenMode,
  activePosition,
  instrument,
  theme,
  tuningNames,
  arrangement,
  keyValue,
  sourceKeyLabel,
  settingsDirty,
  settingsOpen,
  folderInfo,
  syncingFolder,
  libraryStats,
  updater,
  onKeyChange,
  onInstrumentChange,
  onThemeChange,
  onTuningNamesChange,
  onToggleArrangement,
  onOctaveChange,
  onResetSettings,
  onOpenLibrary,
  onOpenPositions,
  onToggleSettings,
  onCloseSettings,
  onChooseFolder,
  onRescanFolders,
  onOpenFolder
}: AppHeaderProps): React.JSX.Element {
  const bpm = score?.bpm ?? entry?.bpm
  const key = score?.key.label ?? entry?.key
  const meter = score ? `${score.timeSignature[0]}/${score.timeSignature[1]}` : entry?.timeSignature
  const appInfo = useAppInfo()
  const settingsRef = useRef<HTMLDivElement | null>(null)
  const shortcutLabel = desktop.platform === 'darwin' ? '⌘,' : 'Ctrl+,'
  const stats: Array<[string, number]> = [
    ['Tracks', libraryStats.total],
    ['In folder', libraryStats.folderTracks],
    ['Studies', libraryStats.demos],
    ['Imported', libraryStats.imported],
    ['MIDI', libraryStats.midi],
    ['Guitar Pro', libraryStats.guitarPro],
    ['Liked', libraryStats.favorites],
    ['Notes', libraryStats.notes]
  ]

  useEffect(() => {
    if (!settingsOpen) return
    const handlePointerDown = (event: MouseEvent): void => {
      if (settingsRef.current && !settingsRef.current.contains(event.target as Node)) {
        onCloseSettings()
      }
    }
    window.addEventListener('mousedown', handlePointerDown)
    return () => window.removeEventListener('mousedown', handlePointerDown)
  }, [settingsOpen, onCloseSettings])

  return (
    <header className="app-header" data-tauri-drag-region="deep">
      <div className="app-header__main">
        <div className="app-header__title-row">
          <h1>{entry?.title ?? 'Fretline'}</h1>
          {entry ? (
            <button
              type="button"
              className={`title-like ${liked ? 'is-liked' : ''}`}
              onClick={onToggleFavorite}
              aria-pressed={liked}
              aria-label={
                liked
                  ? `Remove ${entry.title} from liked tracks`
                  : `Add ${entry.title} to liked tracks`
              }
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
          <select
            className="key-select sound-select-inline"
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
          {score ? (
            <button
              type="button"
              className="library-button"
              onClick={onOpenPositions}
              title="Browse guitar and ukulele positions"
            >
              <MapPin size={14} />
              <span>Position</span>
              <kbd>{positionShortLabel(activePosition)}</kbd>
            </button>
          ) : null}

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

          <div className="header-settings" ref={settingsRef}>
            <button
              type="button"
              className={`library-button settings-button ${settingsOpen ? 'is-active' : ''}`}
              onClick={onToggleSettings}
              aria-expanded={settingsOpen}
              aria-haspopup="dialog"
              title={`Settings (${shortcutLabel})`}
            >
              <Settings size={14} />
              <span>Settings</span>
              <kbd>{shortcutLabel}</kbd>
            </button>

            {settingsOpen ? (
              <div
                className="settings-popover settings-popover--header"
                role="dialog"
                aria-label="Settings"
                data-tauri-drag-region="false"
              >
                <div className="settings-popover__head">
                  <span>Settings</span>
                  <button
                    type="button"
                    className="settings-close"
                    onClick={onCloseSettings}
                    title="Close settings"
                  >
                    <X size={13} />
                  </button>
                </div>

                <section className="settings-block">
                  <div className="settings-block__title">Theme</div>
                  <div className="settings-theme-grid" role="group" aria-label="Interface theme">
                    {THEME_NAMES.map((name) => (
                      <button
                        key={name}
                        type="button"
                        className={`settings-theme ${theme === name ? 'is-active' : ''}`}
                        onClick={() => onThemeChange(name)}
                        aria-pressed={theme === name}
                      >
                        <span
                          className={`settings-theme__swatch settings-theme__swatch--${name}`}
                        />
                        <span>{THEME_LABELS[name]}</span>
                      </button>
                    ))}
                  </div>
                </section>

                <section className="settings-block">
                  <div className="settings-block__title">
                    <Music2 size={11} />
                    Tuning names
                  </div>
                  <div className="settings-presets" role="group" aria-label="Tuning name spelling">
                    {TUNING_NAME_STYLES.map((style) => (
                      <button
                        key={style}
                        type="button"
                        className={tuningNames === style ? 'is-active' : ''}
                        onClick={() => onTuningNamesChange(style)}
                        aria-pressed={tuningNames === style}
                        title={TUNING_NAME_TITLES[style]}
                      >
                        {TUNING_NAME_LABELS[style]}
                      </button>
                    ))}
                  </div>
                  <p className="settings-hint">
                    Auto follows the score key. Sharps and Flats force the tuning spelling.
                  </p>
                </section>

                <section className="settings-block">
                  <div className="settings-block__title">
                    <FolderOpen size={11} />
                    Library folder
                  </div>
                  <div className="settings-folder">
                    <strong>{folderInfo?.name ?? 'Not selected'}</strong>
                    <small title={folderInfo?.path}>
                      {folderInfo?.displayPath ?? 'Choose a folder for your music library.'}
                    </small>
                  </div>
                  <div className="settings-actions">
                    <button
                      type="button"
                      className="settings-action"
                      onClick={onChooseFolder}
                      disabled={syncingFolder}
                    >
                      <FolderCog size={11} />
                      Change
                    </button>
                    <button
                      type="button"
                      className="settings-action"
                      onClick={onRescanFolders}
                      disabled={syncingFolder}
                    >
                      {syncingFolder ? <span className="spinner" /> : <RefreshCw size={11} />}
                      Rescan
                    </button>
                    <button
                      type="button"
                      className="settings-action"
                      onClick={onOpenFolder}
                      disabled={!folderInfo}
                    >
                      <FolderOpen size={11} />
                      Open
                    </button>
                  </div>
                </section>

                <section className="settings-block">
                  <div className="settings-block__title">
                    <BarChart3 size={11} />
                    Library statistics
                  </div>
                  <div className="settings-stats">
                    {stats.map(([label, value]) => (
                      <div key={label} className="settings-stat">
                        <span>{label}</span>
                        <strong>{value.toLocaleString()}</strong>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="settings-block">
                  <div className="settings-block__title">
                    <RefreshCw size={11} />
                    Updates
                  </div>
                  <div className="settings-folder">
                    <strong>
                      {updater.installed
                        ? 'Restart to finish'
                        : updater.update
                          ? `Version ${updater.update.version} is available`
                          : 'Up to date'}
                    </strong>
                    <small>Current version {appInfo?.version ?? '…'}</small>
                  </div>
                  <div className="settings-channel">
                    <span className="settings-channel__label">Update channel</span>
                    <div
                      className="settings-actions settings-actions--channel"
                      role="group"
                      aria-label="Update channel"
                    >
                      <button
                        type="button"
                        className={`settings-action ${updater.channel === 'stable' ? 'is-active' : ''}`}
                        onClick={() => void updater.setChannel('stable')}
                        disabled={updater.checking || updater.installing}
                        aria-pressed={updater.channel === 'stable'}
                      >
                        Stable
                      </button>
                      <button
                        type="button"
                        className={`settings-action ${updater.channel === 'dev' ? 'is-active' : ''}`}
                        onClick={() => void updater.setChannel('dev')}
                        disabled={updater.checking || updater.installing}
                        aria-pressed={updater.channel === 'dev'}
                      >
                        Development
                      </button>
                    </div>
                    <small className="settings-hint">Development includes prerelease builds.</small>
                  </div>
                  <div className="settings-actions">
                    <button
                      type="button"
                      className="settings-action"
                      onClick={() => void updater.check()}
                      disabled={updater.checking || updater.installing}
                    >
                      {updater.checking ? <span className="spinner" /> : <RefreshCw size={11} />}
                      Check now
                    </button>
                    {updater.update && !updater.installed ? (
                      <button
                        type="button"
                        className="settings-action"
                        onClick={() => void updater.install()}
                        disabled={updater.installing}
                      >
                        <Download size={11} />
                        {updater.installing ? 'Downloading' : 'Install'}
                      </button>
                    ) : null}
                    {updater.installed ? (
                      <button
                        type="button"
                        className="settings-action"
                        onClick={() => void updater.restart()}
                      >
                        <RotateCcw size={11} />
                        Restart
                      </button>
                    ) : null}
                  </div>
                  {updater.error ? <small className="settings-error">{updater.error}</small> : null}
                </section>
              </div>
            ) : null}
          </div>
        </div>

        <div
          className="app-version"
          title={appInfo ? `${appInfo.name} ${appInfo.version}` : undefined}
        >
          <span className="app-version__name">Fretline</span>
          <span className="app-version__number">{appInfo ? `v${appInfo.version}` : '…'}</span>
        </div>
      </div>
    </header>
  )
}
