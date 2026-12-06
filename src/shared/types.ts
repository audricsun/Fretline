import type { DifficultyStars } from './difficulty'

export interface LibraryEntry {
  id: string
  title: string
  subtitle: string
  kind: 'demo' | 'import'
  /** Computed 1–5 star difficulty. Missing on entries saved before ratings existed. */
  difficultyStars?: DifficultyStars
  description?: string
  bpm?: number
  duration?: number
  key?: string
  timeSignature?: string
  noteCount?: number
  importedAt?: number
  fileName?: string
  /** Suggested playback sound based on the MIDI's instrument programs. */
  instrumentHint?: 'guitar' | 'piano'
  /** Source file family, when known. */
  format?: 'midi' | 'guitarPro'
  /** Guitar Pro file carries authored chord/position data for the tab. */
  hasPositionInfo?: boolean
  /** Capo fret for Guitar Pro arrangements. */
  capo?: number
  /** Set for files that live in, and are scanned from, the MIDI folder. */
  sourcePath?: string
  autoSynced?: boolean
  fileMtimeMs?: number
  fileSize?: number
  /** Version of the inspection logic that produced this entry. */
  metadataVersion?: number
}

export interface MidiFolderInfo {
  path: string
  displayPath: string
  name: string
  count: number
}

export interface AppInfo {
  name: string
  version: string
}

export interface LibrarySyncResult {
  entries: LibraryEntry[]
  folder: MidiFolderInfo
}

export interface DemoManifestEntry {
  id: string
  title: string
  subtitle: string
  description: string
  file: string
  bpm: number
  key: string
  timeSignature: string
}

export type UpdateChannel = 'stable' | 'dev'

export interface UpdateInfo {
  version: string
  currentVersion: string
  body?: string | null
  date?: string | null
}

export interface UpdateProgress {
  downloaded: number
  total?: number | null
}

export interface FileDropHandlers {
  onEnter?: () => void
  onLeave?: () => void
  onDrop: (paths: string[]) => void
}

export interface GuitarCoachApi {
  app: {
    info: () => Promise<AppInfo>
    legacySettings: () => Promise<string | null>
  }
  library: {
    list: () => Promise<LibraryEntry[]>
    read: (id: string) => Promise<Uint8Array>
    importDialog: () => Promise<LibraryEntry | null>
    importPath: (filePath: string) => Promise<LibraryEntry>
    remove: (id: string) => Promise<void>
    folder: () => Promise<MidiFolderInfo>
    rescan: () => Promise<LibrarySyncResult>
    chooseFolder: () => Promise<LibrarySyncResult | null>
    openFolder: () => Promise<void>
  }
  media: {
    requestMicrophone: () => Promise<boolean>
  }
  resourceUrl: (relative: string) => Promise<string>
  updater: {
    check: () => Promise<UpdateInfo | null>
    channel: () => Promise<UpdateChannel>
    setChannel: (channel: UpdateChannel) => Promise<void>
    downloadAndInstall: (onProgress?: (progress: UpdateProgress) => void) => Promise<void>
    restart: () => Promise<void>
  }
  onFileDrop: (handlers: FileDropHandlers) => Promise<() => void>
  platform: NodeJS.Platform
}
