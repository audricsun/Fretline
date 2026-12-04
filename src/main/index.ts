import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  net,
  protocol,
  shell,
  systemPreferences
} from 'electron'
import { join, basename, extname, resolve, sep } from 'path'
import { pathToFileURL } from 'url'
import { promises as fs, existsSync } from 'fs'
import type { Dirent } from 'fs'
import { createHash, randomUUID } from 'crypto'
import { Midi } from '@tonejs/midi'
import {
  importer as alphaTabImporter,
  Settings as AlphaTabSettings
} from '@coderline/alphatab'
import type {
  DemoManifestEntry,
  LibraryEntry,
  LibrarySyncResult,
  MidiFolderInfo
} from '../shared/types'

const isMac = process.platform === 'darwin'
const MIDI_EXTENSIONS = new Set(['.mid', '.midi'])
const GUITAR_PRO_EXTENSIONS = new Set(['.gp', '.gpx', '.gp3', '.gp4', '.gp5'])
const SUPPORTED_EXTENSIONS = new Set([...MIDI_EXTENSIONS, ...GUITAR_PRO_EXTENSIONS])

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'fretline',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true
    }
  }
])

function samplesDir(): string {
  return app.isPackaged ? join(process.resourcesPath, 'samples') : join(app.getAppPath(), 'resources', 'samples')
}

interface StoredLibrary {
  imports: LibraryEntry[]
  midiFolder?: string
}

function demosDir(): string {
  return app.isPackaged ? join(process.resourcesPath, 'demos') : join(app.getAppPath(), 'resources', 'demos')
}

function userLibraryDir(): string {
  return join(app.getPath('userData'), 'midi')
}

function libraryStorePath(): string {
  return join(app.getPath('userData'), 'library.json')
}

async function ensureUserDirs(): Promise<void> {
  await fs.mkdir(userLibraryDir(), { recursive: true })
}

async function readStore(): Promise<StoredLibrary> {
  try {
    const raw = await fs.readFile(libraryStorePath(), 'utf8')
    const parsed = JSON.parse(raw) as StoredLibrary
    return {
      imports: Array.isArray(parsed.imports) ? parsed.imports : [],
      midiFolder: typeof parsed.midiFolder === 'string' ? parsed.midiFolder : undefined
    }
  } catch {
    return { imports: [] }
  }
}

async function writeStore(store: StoredLibrary): Promise<void> {
  await fs.writeFile(libraryStorePath(), JSON.stringify(store, null, 2), 'utf8')
}

async function readDemoManifest(): Promise<DemoManifestEntry[]> {
  try {
    const raw = await fs.readFile(join(demosDir(), 'manifest.json'), 'utf8')
    return JSON.parse(raw) as DemoManifestEntry[]
  } catch {
    return []
  }
}

function formatKey(midi: Midi): string | undefined {
  const sig = midi.header.keySignatures[0]
  if (!sig) return undefined
  const key = sig.key.trim()
  if (!key) return undefined
  if (sig.scale === 'minor') return `${key} minor`
  return key
}

function formatMeter(midi: Midi): string | undefined {
  const ts = midi.header.timeSignatures[0]?.timeSignature
  if (!ts) return undefined
  return `${ts[0]}/${ts[1]}`
}

const GP_KEY_NAMES: Record<number, string> = {
  [-7]: 'Cb',
  [-6]: 'Gb',
  [-5]: 'Db',
  [-4]: 'Ab',
  [-3]: 'Eb',
  [-2]: 'Bb',
  [-1]: 'F',
  0: 'C',
  1: 'G',
  2: 'D',
  3: 'A',
  4: 'E',
  5: 'B',
  6: 'F#',
  7: 'C#'
}

interface FileInspection extends Partial<LibraryEntry> {
  trackName?: string
}

function inspectGuitarPro(data: Uint8Array): FileInspection {
  const score = alphaTabImporter.ScoreLoader.loadScoreFromBytes(
    data instanceof Uint8Array ? data : new Uint8Array(data),
    new AlphaTabSettings()
  )
  const masterBars = score.masterBars
  if (masterBars.length === 0) throw new Error('This Guitar Pro file has no bars.')

  let noteCount = 0
  let trackCount = 0
  let capo = 0
  let trackName: string | undefined

  for (const track of score.tracks) {
    let trackNotes = 0
    let trackCapo = 0
    for (const staff of track.staves) {
      if (
        !trackName &&
        staff.bars.some((bar) => bar.voices.some((voice) => voice.beats.length > 0))
      ) {
        trackName = track.name
      }
      trackCapo = Math.max(trackCapo, staff.capo ?? 0)
      for (const bar of staff.bars) {
        for (const voice of bar.voices) {
          for (const beat of voice.beats) {
            trackNotes += beat.notes.filter((note) => !note.isPercussion && !note.isDead).length
          }
        }
      }
    }
    if (trackNotes > 0) {
      trackCount++
      noteCount += trackNotes
      capo = trackCapo
      break
    }
  }

  if (noteCount === 0) throw new Error('This Guitar Pro file has no playable notes.')

  const first = masterBars[0]
  const last = masterBars[masterBars.length - 1]
  const endTicks = last.start + last.calculateDuration()
  const bpm = Math.round((score.tempo || first.tempoAutomations[0]?.value || 120) * 10) / 10
  const duration = Math.round(((endTicks / 960) * (60 / bpm)) * 10) / 10
  const keyName = GP_KEY_NAMES[first.keySignature] ?? 'C'
  const scale = first.keySignatureType === 1 ? 'minor' : 'major'
  const timeSignature = `${first.timeSignatureNumerator}/${first.timeSignatureDenominator}`

  return {
    bpm,
    duration,
    key: `${keyName} ${scale}`,
    timeSignature,
    noteCount,
    trackCount,
    instrumentHint: 'guitar',
    format: 'guitarPro',
    capo,
    trackName
  }
}

async function inspectMidi(filePath: string): Promise<Partial<LibraryEntry>> {
  const data = await fs.readFile(filePath)
  const midi = new Midi(new Uint8Array(data))
  const noteCount = midi.tracks.reduce((sum, track) => sum + track.notes.length, 0)
  if (noteCount === 0) throw new Error('This MIDI file has no notes in it.')

  const programs = midi.tracks
    .filter((track) => track.channel !== 9 && track.notes.length > 0)
    .map((track) => track.instrument.number)
  const hasPiano = programs.some((program) => program >= 0 && program <= 7)
  const hasGuitar = programs.some((program) => program >= 24 && program <= 31)
  const instrumentHint: LibraryEntry['instrumentHint'] =
    hasPiano && !hasGuitar ? 'piano' : hasGuitar && !hasPiano ? 'guitar' : undefined

  return {
    bpm: Math.round(midi.header.tempos[0]?.bpm ?? 120),
    duration: Math.round(midi.duration * 10) / 10,
    key: formatKey(midi),
    timeSignature: formatMeter(midi),
    noteCount,
    instrumentHint,
    format: 'midi'
  }
}

async function inspectFile(filePath: string): Promise<FileInspection> {
  const extension = extname(filePath).toLowerCase()
  if (GUITAR_PRO_EXTENSIONS.has(extension)) {
    return inspectGuitarPro(new Uint8Array(await fs.readFile(filePath)))
  }
  return inspectMidi(filePath)
}

function stripLibraryName(fileName: string): string {
  let title = fileName
  while (/\.(mid|midi|gp|gpx|gp3|gp4|gp5)$/i.test(title)) {
    title = title.replace(/\.(mid|midi|gp|gpx|gp3|gp4|gp5)$/i, '')
  }
  return title.trim() || fileName
}

function inferDifficulty(duration?: number): LibraryEntry['difficulty'] {
  if (!duration) return 'Intermediate'
  if (duration < 75) return 'Beginner'
  if (duration > 210) return 'Advanced'
  return 'Intermediate'
}

function candidateMidiFolders(): string[] {
  const home = app.getPath('home')
  return [
    join(home, 'Documents', 'Midi-Library'),
    join(home, 'Music', 'Midi-Library'),
    join(home, 'Music', 'MIDI'),
    join(home, 'Music', 'Midi'),
    join(home, 'Documents', 'MIDI'),
    join(home, 'Desktop', 'Midi-Library')
  ]
}

async function directoryExists(folder: string): Promise<boolean> {
  try {
    return (await fs.stat(folder)).isDirectory()
  } catch {
    return false
  }
}

async function findMidiFiles(folder: string, depth = 0): Promise<string[]> {
  if (depth > 4) return []
  let entries: Dirent[]
  try {
    entries = await fs.readdir(folder, { withFileTypes: true })
  } catch {
    return []
  }

  const files: string[] = []
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue
    const fullPath = join(folder, entry.name)
    if (entry.isDirectory()) {
      files.push(...(await findMidiFiles(fullPath, depth + 1)))
    } else if (entry.isFile() && SUPPORTED_EXTENSIONS.has(extname(entry.name).toLowerCase())) {
      files.push(fullPath)
    }
  }

  return files.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
}

async function resolveMidiFolder(store: StoredLibrary): Promise<string> {
  if (store.midiFolder && (await directoryExists(store.midiFolder))) {
    return store.midiFolder
  }

  let firstExisting: string | null = null
  for (const candidate of candidateMidiFolders()) {
    if (!(await directoryExists(candidate))) continue
    if (!firstExisting) firstExisting = candidate
    if ((await findMidiFiles(candidate)).length > 0) return candidate
  }
  if (firstExisting) return firstExisting

  const fallback = candidateMidiFolders()[0]
  await fs.mkdir(fallback, { recursive: true })
  return fallback
}

function folderDisplayPath(folder: string): string {
  const home = app.getPath('home')
  return folder.startsWith(home) ? `~${folder.slice(home.length)}` : folder
}

function folderInfo(folder: string, count: number): MidiFolderInfo {
  return {
    path: folder,
    displayPath: folderDisplayPath(folder),
    name: basename(folder),
    count
  }
}

async function buildLibraryEntries(store: StoredLibrary): Promise<LibraryEntry[]> {
  const demos = await readDemoManifest()
  const demoEntries: LibraryEntry[] = demos.map((demo) => ({
    id: demo.id,
    kind: 'demo',
    title: demo.title,
    subtitle: demo.subtitle,
    difficulty: demo.difficulty,
    description: demo.description,
    bpm: demo.bpm,
    key: demo.key,
    timeSignature: demo.timeSignature,
    instrumentHint: 'guitar'
  }))
  return [...demoEntries, ...store.imports]
}

async function syncMidiFolder(): Promise<LibrarySyncResult> {
  const store = await readStore()
  const folder = await resolveMidiFolder(store)
  const files = await findMidiFiles(folder)
  const priorByPath = new Map(
    store.imports
      .filter((entry) => entry.autoSynced && entry.sourcePath)
      .map((entry) => [entry.sourcePath as string, entry])
  )

  const folderEntries: LibraryEntry[] = []
  for (const filePath of files) {
    try {
      const stat = await fs.stat(filePath)
      const prior = priorByPath.get(filePath)
      if (prior && prior.fileSize === stat.size && prior.fileMtimeMs === stat.mtimeMs) {
        folderEntries.push(prior)
        priorByPath.delete(filePath)
        continue
      }

      const inspection = await inspectFile(filePath)
      const { trackName, ...info } = inspection
      const isGuitarPro = info.format === 'guitarPro'
      const id = `folder-${createHash('sha1').update(filePath).digest('hex').slice(0, 16)}`
      folderEntries.push({
        id,
        kind: 'import',
        title: stripLibraryName(basename(filePath)),
        subtitle: isGuitarPro
          ? `Guitar Pro${trackName ? ` · ${trackName}` : ''}`
          : `MIDI folder · ${basename(folder)}`,
        fileName: basename(filePath),
        sourcePath: filePath,
        autoSynced: true,
        fileSize: stat.size,
        fileMtimeMs: stat.mtimeMs,
        importedAt: prior?.importedAt ?? Date.now(),
        difficulty: prior?.difficulty ?? inferDifficulty(info.duration),
        description: isGuitarPro
          ? 'Guitar Pro arrangement with its authored tab, tuning and capo. Scanned from your library folder.'
          : 'Scanned from your MIDI folder on startup. Drop a .mid file into the folder to add it to the library.',
        ...info
      })
      priorByPath.delete(filePath)
    } catch (error) {
      console.warn(`[library] skipped ${filePath}:`, error)
    }
  }

  const manualImports = store.imports.filter((entry) => !entry.autoSynced)
  store.imports = [...manualImports, ...folderEntries]
  store.midiFolder = folder
  await writeStore(store)

  return {
    entries: await buildLibraryEntries(store),
    folder: folderInfo(folder, folderEntries.length)
  }
}

function storedImportPath(id: string, fileName?: string): string {
  const extension = fileName ? extname(fileName).toLowerCase() : '.mid'
  const preferred = join(userLibraryDir(), `${id}${extension || '.mid'}`)
  if (existsSync(preferred)) return preferred
  return join(userLibraryDir(), `${id}.mid`)
}

async function importMidiFile(filePath: string): Promise<LibraryEntry> {
  ensureUserDirs()
  const extension = extname(filePath).toLowerCase()
  if (!SUPPORTED_EXTENSIONS.has(extension)) {
    throw new Error('Only MIDI and Guitar Pro files are supported.')
  }

  const inspection = await inspectFile(filePath)
  const { trackName, ...info } = inspection
  const isGuitarPro = info.format === 'guitarPro'
  const id = `import-${randomUUID()}`
  const destination = join(userLibraryDir(), `${id}${extension}`)
  await fs.copyFile(filePath, destination)

  const entry: LibraryEntry = {
    id,
    kind: 'import',
    title: stripLibraryName(basename(filePath)),
    subtitle: isGuitarPro
      ? `Guitar Pro${trackName ? ` · ${trackName}` : ''}`
      : 'Imported MIDI',
    fileName: basename(filePath),
    importedAt: Date.now(),
    difficulty: 'Intermediate',
    description: isGuitarPro
      ? 'Your imported Guitar Pro arrangement with its authored tab, tuning and capo.'
      : 'Your imported MIDI arrangement.',
    ...info
  }

  const store = await readStore()
  store.imports = [entry, ...store.imports]
  await writeStore(store)
  return entry
}

function registerIpc(): void {
  ipcMain.handle('library:list', async (): Promise<LibraryEntry[]> => {
    const store = await readStore()
    store.imports = store.imports.filter((entry) =>
      entry.autoSynced && entry.sourcePath
        ? existsSync(entry.sourcePath)
        : existsSync(storedImportPath(entry.id, entry.fileName))
    )
    return buildLibraryEntries(store)
  })

  ipcMain.handle('library:read', async (_event, id: string): Promise<Uint8Array> => {
    const store = await readStore()
    const imported = store.imports.find((entry) => entry.id === id)
    let filePath: string
    if (imported?.autoSynced && imported.sourcePath) {
      filePath = imported.sourcePath
    } else if (imported) {
      filePath = storedImportPath(imported.id, imported.fileName)
    } else {
      const demo = (await readDemoManifest()).find((entry) => entry.id === id)
      if (!demo) throw new Error('That track could not be found.')
      filePath = join(demosDir(), demo.file)
    }

    if (!existsSync(filePath)) throw new Error('That track file could not be found.')
    return new Uint8Array(await fs.readFile(filePath))
  })

  ipcMain.handle('library:importDialog', async (): Promise<LibraryEntry | null> => {
    const result = await dialog.showOpenDialog({
      title: 'Import a MIDI or Guitar Pro file',
      properties: ['openFile'],
      filters: [
        { name: 'Music files', extensions: ['mid', 'midi', 'gp', 'gpx', 'gp3', 'gp4', 'gp5'] },
        { name: 'MIDI', extensions: ['mid', 'midi'] },
        { name: 'Guitar Pro', extensions: ['gp', 'gpx', 'gp3', 'gp4', 'gp5'] }
      ]
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return importMidiFile(result.filePaths[0])
  })

  ipcMain.handle('library:importPath', async (_event, filePath: string): Promise<LibraryEntry> => {
    return importMidiFile(filePath)
  })

  ipcMain.handle('library:remove', async (_event, id: string): Promise<void> => {
    const store = await readStore()
    const entry = store.imports.find((item) => item.id === id)
    if (entry?.autoSynced) {
      throw new Error('This track comes from your library folder. Remove the file from the folder instead.')
    }
    store.imports = store.imports.filter((item) => item.id !== id)
    await writeStore(store)
    await fs.rm(storedImportPath(id, entry?.fileName), { force: true })
  })

  ipcMain.handle('library:folder', async (): Promise<MidiFolderInfo> => {
    const store = await readStore()
    const folder = await resolveMidiFolder(store)
    return folderInfo(folder, store.imports.filter((entry) => entry.autoSynced).length)
  })

  ipcMain.handle('library:rescan', async (): Promise<LibrarySyncResult> => {
    return syncMidiFolder()
  })

  ipcMain.handle('library:chooseFolder', async (): Promise<LibrarySyncResult | null> => {
    const result = await dialog.showOpenDialog({
      title: 'Choose your MIDI library folder',
      buttonLabel: 'Use this folder',
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || result.filePaths.length === 0) return null
    const store = await readStore()
    store.midiFolder = result.filePaths[0]
    await writeStore(store)
    return syncMidiFolder()
  })

  ipcMain.handle('library:openFolder', async (): Promise<void> => {
    const store = await readStore()
    const folder = await resolveMidiFolder(store)
    await fs.mkdir(folder, { recursive: true })
    await shell.openPath(folder)
  })

  ipcMain.handle('media:requestMicrophone', async (): Promise<boolean> => {
    if (process.platform !== 'darwin') return true
    const status = systemPreferences.getMediaAccessStatus('microphone')
    if (status === 'granted') return true
    return systemPreferences.askForMediaAccess('microphone')
  })
}

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 700,
    show: false,
    backgroundColor: '#12100d',
    title: 'Fretline',
    titleBarStyle: isMac ? 'hiddenInset' : 'default',
    trafficLightPosition: isMac ? { x: 18, y: 22 } : undefined,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  win.once('ready-to-show', () => win.show())

  win.webContents.on('console-message', (event) => {
    if (process.env.DEBUG_RENDERER) {
      console.log(`[renderer:${event.level}] ${event.message}`)
    }
  })

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url)
    return { action: 'deny' }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  const screenshotPath = process.env.SCREENSHOT_PATH
  if (screenshotPath) {
    const delay = Number(process.env.SCREENSHOT_DELAY ?? 3500)
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        try {
          const image = await win.webContents.capturePage()
          await fs.writeFile(screenshotPath, image.toPNG())
          console.log(`[screenshot] wrote ${screenshotPath}`)
        } catch (error) {
          console.error('[screenshot] failed', error)
        } finally {
          app.quit()
        }
      }, delay)
    })
  }

  return win
}

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')

const hasSingleInstanceLock = app.requestSingleInstanceLock()

if (!hasSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const [window] = BrowserWindow.getAllWindows()
    if (window) {
      if (window.isMinimized()) window.restore()
      window.focus()
    }
  })

  app.whenReady().then(async () => {
    app.setName('Fretline')
    await ensureUserDirs()

    protocol.handle('fretline', (request) => {
      try {
        const url = new URL(request.url)
        if (url.hostname !== 'samples') {
          return new Response('Not found', { status: 404 })
        }
        const root = samplesDir()
        const relative = decodeURIComponent(url.pathname).replace(/^\/+/, '')
        const filePath = resolve(root, relative)
        if (filePath !== root && !filePath.startsWith(root + sep)) {
          return new Response('Forbidden', { status: 403 })
        }
        return net.fetch(pathToFileURL(filePath).toString())
      } catch {
        return new Response('Not found', { status: 404 })
      }
    })

    registerIpc()
    createWindow()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('window-all-closed', () => {
    if (!isMac) app.quit()
  })
}
