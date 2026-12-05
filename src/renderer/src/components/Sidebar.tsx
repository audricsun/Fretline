import { useEffect, useRef, useState } from 'react'
import {
  FileMusic,
  FolderOpen,
  Heart,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Star,
  Trash2,
  X
} from 'lucide-react'
import type { LibraryEntry, MidiFolderInfo } from '../../../shared/types'
import type { DifficultyStars } from '../../../shared/difficulty'
import { formatTime } from '../lib/format'
import { lastPlayedAt, readPlayHistory, type PlayHistory } from '../lib/play-history'
import { useAppInfo } from '../hooks/useAppInfo'
import { StarRating } from './StarRating'

interface SidebarProps {
  entries: LibraryEntry[]
  selectedId: string | null
  favorites: Set<string>
  onToggleFavorite: (entry: LibraryEntry) => void
  isPlaying: boolean
  importing: boolean
  syncingFolder: boolean
  folderInfo: MidiFolderInfo | null
  onSelect: (entry: LibraryEntry) => void
  onImport: () => void
  onRemove: (entry: LibraryEntry) => void
  onRescanFolders: () => void
  onChooseFolder: () => void
  onOpenFolder: () => void
  onClose?: () => void
}

type LibrarySort = 'default' | 'recent' | 'difficultyDesc' | 'difficultyAsc'
type FileFilter = 'all' | 'midi' | 'guitarPro'

interface LibraryPrefs {
  sort: LibrarySort
  fileType: FileFilter
  positionsOnly: boolean
  favoritesOnly: boolean
  difficulties: DifficultyStars[]
}

const LIBRARY_PREFS_KEY = 'fretline:v1:library-prefs'

function readLibraryPrefs(): LibraryPrefs {
  const fallback: LibraryPrefs = {
    sort: 'default',
    fileType: 'all',
    positionsOnly: false,
    favoritesOnly: false,
    difficulties: []
  }
  try {
    const parsed = JSON.parse(window.localStorage.getItem(LIBRARY_PREFS_KEY) ?? '{}') as Record<
      string,
      unknown
    >
    const sort: LibrarySort =
      parsed.sort === 'recent' ||
      parsed.sort === 'difficultyDesc' ||
      parsed.sort === 'difficultyAsc'
        ? parsed.sort
        : 'default'
    const fileType: FileFilter =
      parsed.fileType === 'midi' || parsed.fileType === 'guitarPro' ? parsed.fileType : 'all'
    const difficulties = Array.isArray(parsed.difficulties)
      ? parsed.difficulties.filter(
          (value): value is DifficultyStars =>
            value === 1 || value === 2 || value === 3 || value === 4 || value === 5
        )
      : []
    return {
      sort,
      fileType,
      positionsOnly: parsed.positionsOnly === true,
      favoritesOnly: parsed.favoritesOnly === true,
      difficulties
    }
  } catch {
    return fallback
  }
}

function sortEntries(
  entries: LibraryEntry[],
  sort: LibrarySort,
  history: PlayHistory
): LibraryEntry[] {
  if (sort === 'default') return entries
  const sorted = [...entries]
  if (sort === 'recent') {
    sorted.sort((a, b) => lastPlayedAt(history, b.id) - lastPlayedAt(history, a.id))
  } else {
    const direction = sort === 'difficultyDesc' ? -1 : 1
    sorted.sort((a, b) => {
      const difference = (a.difficultyStars ?? 0) - (b.difficultyStars ?? 0)
      return difference === 0 ? 0 : difference * direction
    })
  }
  return sorted
}

function isMidiEntry(entry: LibraryEntry): boolean {
  return entry.format === 'midi' || (entry.kind === 'demo' && entry.format === undefined)
}

export function Sidebar({
  entries,
  selectedId,
  favorites,
  onToggleFavorite,
  isPlaying,
  importing,
  syncingFolder,
  folderInfo,
  onSelect,
  onImport,
  onRemove,
  onRescanFolders,
  onChooseFolder,
  onOpenFolder,
  onClose
}: SidebarProps): React.JSX.Element {
  const [query, setQuery] = useState('')
  const [prefs, setPrefs] = useState<LibraryPrefs>(readLibraryPrefs)
  const [playHistory] = useState<PlayHistory>(readPlayHistory)
  const searchRef = useRef<HTMLInputElement | null>(null)
  const appInfo = useAppInfo()

  useEffect(() => {
    try {
      window.localStorage.setItem(LIBRARY_PREFS_KEY, JSON.stringify(prefs))
    } catch {
      // Ignore storage quota errors.
    }
  }, [prefs])

  useEffect(() => {
    const handleKey = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement
      if (event.key === '/' && !['INPUT', 'TEXTAREA'].includes(target.tagName)) {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [])

  const queryText = query.trim().toLowerCase()
  const filtering =
    queryText.length > 0 ||
    prefs.fileType !== 'all' ||
    prefs.positionsOnly ||
    prefs.favoritesOnly ||
    prefs.difficulties.length > 0

  const filtered = entries.filter((entry) => {
    if (queryText) {
      const haystack = `${entry.title} ${entry.subtitle} ${entry.description ?? ''}`.toLowerCase()
      if (!haystack.includes(queryText)) return false
    }
    if (prefs.fileType === 'midi' && !isMidiEntry(entry)) return false
    if (prefs.fileType === 'guitarPro' && entry.format !== 'guitarPro') return false
    if (prefs.favoritesOnly && !favorites.has(entry.id)) return false
    if (prefs.positionsOnly && !entry.hasPositionInfo) return false
    if (
      prefs.difficulties.length > 0 &&
      (!entry.difficultyStars || !prefs.difficulties.includes(entry.difficultyStars))
    ) {
      return false
    }
    return true
  })

  const visible = sortEntries(filtered, prefs.sort, playHistory)
  const demos = visible.filter((entry) => entry.kind === 'demo')
  const folderTracks = visible.filter((entry) => entry.kind === 'import' && entry.autoSynced)
  const manualImports = visible.filter((entry) => entry.kind === 'import' && !entry.autoSynced)
  const noMatches = visible.length === 0
  const sortedMode = prefs.sort !== 'default'

  const updatePrefs = (patch: Partial<LibraryPrefs>): void => {
    setPrefs((previous) => ({ ...previous, ...patch }))
  }

  const toggleDifficulty = (stars: DifficultyStars): void => {
    updatePrefs({
      difficulties: prefs.difficulties.includes(stars)
        ? prefs.difficulties.filter((value) => value !== stars)
        : [...prefs.difficulties, stars]
    })
  }

  const renderRow = (entry: LibraryEntry, index: number): React.JSX.Element => {
    const active = entry.id === selectedId
    const liked = favorites.has(entry.id)
    const removable = entry.kind === 'import' && !entry.autoSynced
    return (
      <li key={entry.id} style={{ animationDelay: `${Math.min(index * 35, 280)}ms` }}>
        <div
          role="button"
          tabIndex={0}
          className={`track-row ${active ? 'is-active' : ''} ${active && isPlaying ? 'is-playing' : ''} ${removable ? 'has-remove' : ''}`}
          onClick={() => onSelect(entry)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              onSelect(entry)
            }
          }}
        >
          <span className="track-index">{String(index + 1).padStart(2, '0')}</span>
          <span className="track-main">
            <span className="track-title-row">
              <span className="track-title">{entry.title}</span>
              <button
                type="button"
                className={`track-like ${liked ? 'is-liked' : ''}`}
                onClick={(event) => {
                  event.stopPropagation()
                  onToggleFavorite(entry)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.stopPropagation()
                }}
                aria-pressed={liked}
                aria-label={
                  liked
                    ? `Remove ${entry.title} from liked tracks`
                    : `Add ${entry.title} to liked tracks`
                }
                title={liked ? 'Remove from liked' : 'Add to liked'}
              >
                <Heart size={12} strokeWidth={2} fill={liked ? 'currentColor' : 'none'} />
              </button>
            </span>
            <span className="track-sub">{entry.subtitle}</span>
            <span className="track-meta">
              {entry.difficultyStars ? <StarRating stars={entry.difficultyStars} size={9} /> : null}
              <span>{entry.bpm ? `${entry.bpm} BPM` : 'MIDI'}</span>
              {entry.duration ? <span>{formatTime(entry.duration)}</span> : null}
            </span>
          </span>
          {removable ? (
            <button
              type="button"
              className="track-remove"
              title="Remove from library"
              onClick={(event) => {
                event.stopPropagation()
                onRemove(entry)
              }}
            >
              <Trash2 size={12} />
            </button>
          ) : null}
          {active ? (
            <span className="track-pulse" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          ) : null}
        </div>
      </li>
    )
  }

  const folderCard =
    folderInfo && !filtering ? (
      <div className="folder-card">
        <button
          type="button"
          className="folder-card__main"
          onClick={onOpenFolder}
          title={`Open ${folderInfo.path}`}
        >
          <span className="folder-card__icon">
            <FolderOpen size={14} />
          </span>
          <span className="folder-card__text">
            <strong>{folderInfo.name}</strong>
            <small>{folderInfo.displayPath}</small>
          </span>
        </button>
        <div className="folder-card__actions">
          <button
            type="button"
            className="folder-action"
            onClick={onRescanFolders}
            disabled={syncingFolder}
            title="Rescan the library folder"
          >
            {syncingFolder ? <span className="spinner" /> : <RefreshCw size={12} />}
          </button>
          <button
            type="button"
            className="folder-action"
            onClick={onChooseFolder}
            disabled={syncingFolder}
            title="Choose a different library folder"
          >
            <Settings2 size={12} />
          </button>
        </div>
      </div>
    ) : null

  return (
    <aside className="sidebar">
      <div className="sidebar-top">
        <div className="brand">
          <svg className="brand-mark" viewBox="0 0 38 38" aria-hidden="true">
            <rect
              x="0.75"
              y="0.75"
              width="36.5"
              height="36.5"
              rx="10"
              className="brand-mark__frame"
            />
            {[8, 12.2, 16.4, 20.6, 24.8, 29].map((x, index) => (
              <line
                key={x}
                x1={x}
                x2={x}
                y1={index === 0 || index === 5 ? 10 : 8}
                y2={index === 0 || index === 5 ? 28 : 30}
                className="brand-mark__string"
              />
            ))}
            <line x1="6.5" x2="31.5" y1="15" y2="15" className="brand-mark__fret" />
            <line x1="6.5" x2="31.5" y1="23" y2="23" className="brand-mark__fret" />
            <circle cx="20.6" cy="19" r="2.5" className="brand-mark__dot" />
          </svg>
          <div className="brand-text">
            <span className="brand-name">Fretline</span>
            <span className="brand-tag">Guitar coach</span>
          </div>
          {onClose ? (
            <button type="button" className="sidebar-close" onClick={onClose} title="Close library">
              <X size={15} />
            </button>
          ) : null}
        </div>

        <label className="search-box">
          <Search size={14} />
          <input
            ref={searchRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search the library"
            aria-label="Search the library"
            autoFocus
          />
          <kbd>/</kbd>
        </label>
      </div>

      <div className="library-tools">
        <label className="library-sort">
          <span>Sort</span>
          <select
            value={prefs.sort}
            onChange={(event) => updatePrefs({ sort: event.target.value as LibrarySort })}
            aria-label="Sort library"
          >
            <option value="default">Default</option>
            <option value="recent">Recently played</option>
            <option value="difficultyDesc">Level · high to low</option>
            <option value="difficultyAsc">Level · low to high</option>
          </select>
        </label>

        <div className="library-segmented" role="group" aria-label="Filter by file type">
          <button
            type="button"
            className={prefs.fileType === 'all' ? 'is-active' : ''}
            onClick={() => updatePrefs({ fileType: 'all' })}
            aria-pressed={prefs.fileType === 'all'}
          >
            All
          </button>
          <button
            type="button"
            className={prefs.fileType === 'midi' ? 'is-active' : ''}
            onClick={() => updatePrefs({ fileType: 'midi' })}
            aria-pressed={prefs.fileType === 'midi'}
          >
            MIDI
          </button>
          <button
            type="button"
            className={prefs.fileType === 'guitarPro' ? 'is-active' : ''}
            onClick={() => updatePrefs({ fileType: 'guitarPro' })}
            aria-pressed={prefs.fileType === 'guitarPro'}
          >
            GP
          </button>
        </div>

        <button
          type="button"
          className={`library-position-toggle ${prefs.positionsOnly ? 'is-active' : ''}`}
          onClick={() => updatePrefs({ positionsOnly: !prefs.positionsOnly })}
          aria-pressed={prefs.positionsOnly}
          title="Only tracks with authored chord and position data"
        >
          Positions
        </button>

        <button
          type="button"
          className={`library-position-toggle library-favorites-toggle ${prefs.favoritesOnly ? 'is-active' : ''}`}
          onClick={() => updatePrefs({ favoritesOnly: !prefs.favoritesOnly })}
          aria-pressed={prefs.favoritesOnly}
          title="Only show liked tracks"
        >
          <Heart size={10} fill={prefs.favoritesOnly ? 'currentColor' : 'none'} />
          Liked
        </button>
      </div>

      <div className="library-level-filter" role="group" aria-label="Filter by difficulty">
        <span>Level</span>
        {([1, 2, 3, 4, 5] as DifficultyStars[]).map((stars) => {
          const active = prefs.difficulties.includes(stars)
          return (
            <button
              key={stars}
              type="button"
              className={`library-level-chip ${active ? 'is-active' : ''}`}
              onClick={() => toggleDifficulty(stars)}
              aria-pressed={active}
              title={`${stars} star${stars === 1 ? '' : 's'}`}
            >
              <Star size={9} fill={active ? 'currentColor' : 'none'} />
              {stars}
            </button>
          )
        })}
        {prefs.difficulties.length > 0 ? (
          <button
            type="button"
            className="library-filter-clear"
            onClick={() => updatePrefs({ difficulties: [] })}
          >
            Clear
          </button>
        ) : null}
      </div>

      <div className="library-scroll">
        {sortedMode ? (
          <>
            {folderCard}
            {visible.length > 0 ? (
              <>
                <div className={`section-label ${folderCard ? 'section-label--spaced' : ''}`}>
                  <span>All tracks</span>
                  <span>{visible.length}</span>
                </div>
                <ul className="track-list">
                  {visible.map((entry, index) => renderRow(entry, index))}
                </ul>
              </>
            ) : null}
          </>
        ) : (
          <>
            {folderInfo && (!filtering || folderTracks.length > 0) ? (
              <>
                <div className="section-label">
                  <span>Library folder</span>
                  <span>{filtering ? folderTracks.length : folderInfo.count}</span>
                </div>

                {folderCard}

                {folderTracks.length > 0 ? (
                  <ul className="track-list">
                    {folderTracks.map((entry, index) => renderRow(entry, index))}
                  </ul>
                ) : (
                  <p className="folder-empty">
                    No tracks yet. Drop MIDI or Guitar Pro files into{' '}
                    <strong>{folderInfo.name}</strong>.
                  </p>
                )}
              </>
            ) : null}

            {demos.length > 0 || !filtering ? (
              <>
                <div className="section-label section-label--spaced">
                  <span>Repertoire</span>
                  <span>{demos.length}</span>
                </div>
                <ul className="track-list">
                  {demos.map((entry, index) => renderRow(entry, index))}
                </ul>
              </>
            ) : null}

            {manualImports.length > 0 ? (
              <>
                <div className="section-label section-label--spaced">
                  <span>Imported</span>
                  <span>{manualImports.length}</span>
                </div>
                <ul className="track-list">
                  {manualImports.map((entry, index) => renderRow(entry, index))}
                </ul>
              </>
            ) : null}
          </>
        )}

        {filtering && noMatches ? (
          <p className="sidebar-empty sidebar-empty--wide">
            {prefs.favoritesOnly && !queryText
              ? 'No liked tracks yet. Tap the heart next to a song to add it.'
              : queryText
                ? `No tracks match “${query}”.`
                : 'No tracks match these filters.'}
          </p>
        ) : null}

        {!filtering && folderTracks.length === 0 && manualImports.length === 0 ? (
          <div className="import-note">
            <FileMusic size={14} />
            <p>
              Bring your own MIDI or Guitar Pro arrangement. Drop a file into your library folder,
              or import one here and Fretline will work out a playable tab.
            </p>
          </div>
        ) : null}
      </div>

      <div className="sidebar-bottom">
        <button type="button" className="import-button" onClick={onImport} disabled={importing}>
          <span className="import-button__icon">
            {importing ? <span className="spinner" /> : <Plus size={16} />}
          </span>
          <span>
            <strong>{importing ? 'Reading file…' : 'Import music'}</strong>
            <small>.mid · .gp · .gpx · drop anywhere</small>
          </span>
        </button>
        <div className="sidebar-foot">
          <span className="sidebar-foot__dot" />
          Local-first · your audio stays here
          {appInfo ? (
            <span className="sidebar-foot__version" title={`${appInfo.name} ${appInfo.version}`}>
              v{appInfo.version}
            </span>
          ) : null}
        </div>
      </div>
    </aside>
  )
}
