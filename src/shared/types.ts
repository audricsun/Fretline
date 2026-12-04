export type Difficulty = 'Beginner' | 'Intermediate' | 'Advanced'

export interface LibraryEntry {
  id: string
  title: string
  subtitle: string
  kind: 'demo' | 'import'
  difficulty?: Difficulty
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
  /** Capo fret for Guitar Pro arrangements. */
  capo?: number
  /** Set for files that live in, and are scanned from, the MIDI folder. */
  sourcePath?: string
  autoSynced?: boolean
  fileMtimeMs?: number
  fileSize?: number
}

export interface MidiFolderInfo {
  path: string
  displayPath: string
  name: string
  count: number
}

export interface LibrarySyncResult {
  entries: LibraryEntry[]
  folder: MidiFolderInfo
}

export interface DemoManifestEntry {
  id: string
  title: string
  subtitle: string
  difficulty: Difficulty
  description: string
  file: string
  bpm: number
  key: string
  timeSignature: string
}

export interface GuitarCoachApi {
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
  pathForFile: (file: File) => string
  platform: NodeJS.Platform
}
