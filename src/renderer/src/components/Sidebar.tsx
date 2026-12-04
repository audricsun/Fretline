import { useEffect, useRef, useState } from 'react'
import { FileMusic, FolderOpen, Plus, RefreshCw, Search, Settings2, Trash2, X } from 'lucide-react'
import type { LibraryEntry, MidiFolderInfo } from '../../../shared/types'
import { formatTime } from '../lib/format'

interface SidebarProps {
  entries: LibraryEntry[]
  selectedId: string | null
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

function DifficultyDots({ difficulty }: { difficulty?: string }): React.JSX.Element {
  const bars = difficulty === 'Advanced' ? 3 : difficulty === 'Intermediate' ? 2 : 1
  return (
    <span className={`difficulty-dots difficulty-dots--${difficulty?.toLowerCase() ?? 'beginner'}`}>
      {Array.from({ length: 3 }, (_, index) => (
        <i key={index} className={index < bars ? 'is-on' : ''} />
      ))}
    </span>
  )
}

export function Sidebar({
  entries,
  selectedId,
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
  const searchRef = useRef<HTMLInputElement | null>(null)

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

  const filtered = entries.filter((entry) => {
    if (!query.trim()) return true
    const haystack = `${entry.title} ${entry.subtitle} ${entry.description ?? ''}`.toLowerCase()
    return haystack.includes(query.trim().toLowerCase())
  })
  const demos = filtered.filter((entry) => entry.kind === 'demo')
  const folderTracks = filtered.filter((entry) => entry.kind === 'import' && entry.autoSynced)
  const manualImports = filtered.filter((entry) => entry.kind === 'import' && !entry.autoSynced)
  const searching = query.trim().length > 0
  const noMatches = filtered.length === 0

  const renderRow = (entry: LibraryEntry, index: number): React.JSX.Element => {
    const active = entry.id === selectedId
    return (
      <li key={entry.id} style={{ animationDelay: `${Math.min(index * 35, 280)}ms` }}>
        <div
          role="button"
          tabIndex={0}
          className={`track-row ${active ? 'is-active' : ''} ${active && isPlaying ? 'is-playing' : ''}`}
          onClick={() => onSelect(entry)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              onSelect(entry)
            }
          }}
        >
          <span className="track-index">{String(index + 1).padStart(2, '0')}</span>
          <span className="track-main">
            <span className="track-title">{entry.title}</span>
            <span className="track-sub">{entry.subtitle}</span>
            <span className="track-meta">
              <DifficultyDots difficulty={entry.difficulty} />
              <span>{entry.bpm ? `${entry.bpm} BPM` : 'MIDI'}</span>
              {entry.duration ? <span>{formatTime(entry.duration)}</span> : null}
            </span>
          </span>
          {entry.kind === 'import' && !entry.autoSynced ? (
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

  return (
    <aside className="sidebar">
      <div className="sidebar-top">
        <div className="brand">
          <svg className="brand-mark" viewBox="0 0 38 38" aria-hidden="true">
            <rect x="0.75" y="0.75" width="36.5" height="36.5" rx="10" className="brand-mark__frame" />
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

      <div className="library-scroll">
        {folderInfo && (!searching || folderTracks.length > 0) ? (
          <>
            <div className="section-label">
              <span>Library folder</span>
              <span>{searching ? folderTracks.length : folderInfo.count}</span>
            </div>

            {!searching ? (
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
            ) : null}

            {folderTracks.length > 0 ? (
              <ul className="track-list">{folderTracks.map((entry, index) => renderRow(entry, index))}</ul>
            ) : (
              <p className="folder-empty">
                No tracks yet. Drop MIDI or Guitar Pro files into <strong>{folderInfo.name}</strong>.
              </p>
            )}
          </>
        ) : null}

        <div className="section-label section-label--spaced">
          <span>Repertoire</span>
          <span>{demos.length}</span>
        </div>
        <ul className="track-list">{demos.map((entry, index) => renderRow(entry, index))}</ul>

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

        {searching && noMatches ? (
          <p className="sidebar-empty sidebar-empty--wide">No tracks match “{query}”.</p>
        ) : null}

        {!searching && folderTracks.length === 0 && manualImports.length === 0 ? (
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
          <span className="import-button__icon">{importing ? <span className="spinner" /> : <Plus size={16} />}</span>
          <span>
            <strong>{importing ? 'Reading file…' : 'Import music'}</strong>
            <small>.mid · .gp · .gpx · drop anywhere</small>
          </span>
        </button>
        <div className="sidebar-foot">
          <span className="sidebar-foot__dot" />
          Local-first · your audio stays here
        </div>
      </div>
    </aside>
  )
}
