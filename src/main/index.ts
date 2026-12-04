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
import { TextDecoder } from 'util'
import { Midi } from '@tonejs/midi'
import {
  importer as alphaTabImporter,
  Settings as AlphaTabSettings
} from '@coderline/alphatab'
import { computeDifficulty, type DifficultyResult } from '../shared/difficulty'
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
// Bump when file inspection changes so cached folder entries get refreshed.
const LIBRARY_METADATA_VERSION = 3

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

// Guitar Pro 3/4/5 files do not declare their text encoding. Files authored on
// Chinese systems commonly store strings as GBK/GB18030 or Big5, but alphaTab
// decodes them byte-for-byte (Latin-1), which surfaces as mojibake such as
// "Ö÷ÐýÂÉ" instead of "主旋律". These helpers recover the original bytes and
// pick the encoding that yields the most plausible Chinese track names.
const LEGACY_GP_ENCODINGS = ['gb18030', 'big5'] as const

const LEGACY_GP_HINTS = new Set(
  Array.from(
    '主旋律旋律伴奏吉他贝斯鼓钢琴电子木电节奏独奏前奏间奏尾奏华彩混音打击乐键盘弦背景音轨人声演唱和声效果器合成器民谣古典摇滚流行爵士蓝调金属朋克乡村雷鬼灵魂福音放克迪斯科舞曲说唱嘻哈电音氛围管风琴口琴小提琴大提琴贝司架子鼓手鼓铃鼓沙锤三角铁电钢琴合成贝斯木吉他电吉他原声吉他失真吉他清音吉他节奏吉他主音吉他分解和弦扫弦拨弦指弹拨片泛音滑音推弦揉弦颤音摇把哇音合唱延迟混响失真过载法兹均衡压缩限幅降噪鼓组音效打击板電子琴鍵盤貝斯鼓聲樂器弦樂團鋼琴電吉他木吉他節奏獨奏華彩混音打擊樂背景音樂音軌人聲演唱和聲效果器合成器旋律伴奏主旋律搖滾爵士藍調金屬朋克鄉村靈魂福音放克迪斯可舞曲說唱嘻哈氛圍口琴小提琴大提琴貝司架子鼓手鼓鈴鼓沙錘三角鐵電鋼琴合成貝斯原聲吉他失真吉他清音吉他節奏吉他主音吉他分解和弦掃弦撥弦指彈撥片泛音滑音推弦揉弦顫音合唱延遲混響失真過載法茲均衡壓縮限幅降噪鼓組音效'
  )
)

function looksLikeLegacyMojibake(value: string): boolean {
  if (!value) return false
  let highBytes = 0
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0
    if (code > 0xff) return false
    if (code >= 0x80) highBytes++
  }
  return highBytes > 0
}

function legacyBytes(value: string): Uint8Array | null {
  const bytes = new Uint8Array(value.length)
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index)
    if (code > 0xff) return null
    bytes[index] = code
  }
  return bytes
}

function scoreLegacyDecoding(value: string): number {
  let score = 0
  for (const character of value) {
    if (LEGACY_GP_HINTS.has(character)) score += 3
    else if (character === '\uFFFD') score -= 10
    else if (character.charCodeAt(0) < 0x20) score -= 5
    else if (character >= '\u4e00' && character <= '\u9fff') score += 1
  }
  return score
}

function repairLegacyGpStrings(values: Array<string | undefined>): (value?: string) => string | undefined {
  const candidates = values.filter(
    (value): value is string => typeof value === 'string' && looksLikeLegacyMojibake(value)
  )
  if (candidates.length === 0) return (value) => value

  let bestEncoding: (typeof LEGACY_GP_ENCODINGS)[number] | null = null
  let bestScore = 0

  for (const encoding of LEGACY_GP_ENCODINGS) {
    let total = 0
    let usable = true
    for (const value of candidates) {
      const bytes = legacyBytes(value)
      if (!bytes) {
        usable = false
        break
      }
      try {
        total += scoreLegacyDecoding(new TextDecoder(encoding, { fatal: true }).decode(bytes))
      } catch {
        usable = false
        break
      }
    }
    if (usable && total > bestScore) {
      bestScore = total
      bestEncoding = encoding
    }
  }

  if (!bestEncoding || bestScore < 3) return (value) => value

  const decoder = new TextDecoder(bestEncoding, { fatal: true })
  return (value) => {
    if (typeof value !== 'string' || !looksLikeLegacyMojibake(value)) return value
    const bytes = legacyBytes(value)
    if (!bytes) return value
    try {
      return decoder.decode(bytes)
    } catch {
      return value
    }
  }
}

interface FileInspection extends Partial<LibraryEntry> {
  trackName?: string
}

interface DifficultyNoteGroups {
  groups: Map<number, Set<number>>
  firstTick: number
  lastTick: number
}

function difficultyNoteGroups(): DifficultyNoteGroups {
  return {
    groups: new Map(),
    firstTick: Number.POSITIVE_INFINITY,
    lastTick: 0
  }
}

function addDifficultyNote(
  state: DifficultyNoteGroups,
  tick: number,
  midi: number,
  endTick: number
): void {
  if (!Number.isFinite(midi) || midi <= 0) return
  let pitches = state.groups.get(tick)
  if (!pitches) {
    pitches = new Set()
    state.groups.set(tick, pitches)
  }
  pitches.add(Math.round(midi))
  state.firstTick = Math.min(state.firstTick, tick)
  state.lastTick = Math.max(state.lastTick, endTick)
}

function difficultyFromGroups(
  state: DifficultyNoteGroups,
  durationSeconds: number
): DifficultyResult {
  let noteCount = 0
  let chordEventCount = 0
  let totalChordNotes = 0

  for (const pitches of state.groups.values()) {
    noteCount += pitches.size
    if (pitches.size >= 2) {
      chordEventCount++
      totalChordNotes += pitches.size
    }
  }

  return computeDifficulty({
    noteCount,
    eventCount: state.groups.size,
    chordEventCount,
    totalChordNotes,
    durationSeconds
  })
}

function difficultyFromMidi(midi: Midi): DifficultyResult {
  const ppq = midi.header.ppq
  const grid = Math.max(1, Math.round(ppq / 4))
  const bpm = midi.header.tempos[0]?.bpm ?? 120
  const state = difficultyNoteGroups()

  for (const track of midi.tracks) {
    if (track.channel === 9) continue
    for (const note of track.notes) {
      const tick = Math.max(0, Math.round(note.ticks / grid) * grid)
      const endTick = tick + Math.max(grid, Math.round(note.durationTicks / grid) * grid)
      addDifficultyNote(state, tick, note.midi, endTick)
    }
  }

  const activeTicks = state.lastTick - state.firstTick
  const durationSeconds =
    Number.isFinite(state.firstTick) && activeTicks > 0
      ? (activeTicks / ppq) * (60 / bpm)
      : 0
  return difficultyFromGroups(state, durationSeconds)
}

function inspectGuitarPro(data: Uint8Array): FileInspection {
  const score = alphaTabImporter.ScoreLoader.loadScoreFromBytes(
    data instanceof Uint8Array ? data : new Uint8Array(data),
    new AlphaTabSettings()
  )
  const masterBars = score.masterBars
  if (masterBars.length === 0) throw new Error('This Guitar Pro file has no bars.')

  const decodeLegacy = repairLegacyGpStrings([
    score.title,
    score.subTitle,
    score.artist,
    score.album,
    ...score.tracks.map((track) => track.name)
  ])

  let noteCount = 0
  let capo = 0
  let trackName: string | undefined
  let hasPositionInfo = false
  const difficultyState = difficultyNoteGroups()

  for (const track of score.tracks) {
    let trackNotes = 0
    let trackCapo = 0
    let trackHasPositionInfo = false
    for (const staff of track.staves) {
      if (
        !trackName &&
        staff.bars.some((bar) => bar.voices.some((voice) => voice.beats.length > 0))
      ) {
        trackName = decodeLegacy(track.name)
      }
      if (staff.chords && staff.chords.size > 0) trackHasPositionInfo = true
      trackCapo = Math.max(trackCapo, staff.capo ?? 0)
      for (const bar of staff.bars) {
        const masterBar = bar.masterBar
        if (!masterBar) continue
        for (const voice of bar.voices) {
          for (const beat of voice.beats) {
            const playable = beat.notes.filter((note) => !note.isPercussion && !note.isDead)
            trackNotes += playable.length
            if (playable.length === 0 || beat.graceType) continue

            const tick = masterBar.start + beat.playbackStart
            const endTick = tick + Math.max(1, beat.playbackDuration)
            difficultyState.lastTick = Math.max(difficultyState.lastTick, endTick)
            for (const note of playable) {
              if (note.isTieDestination) continue
              addDifficultyNote(difficultyState, tick, note.realValue, endTick)
            }
          }
        }
      }
    }
    if (trackNotes > 0) {
      noteCount += trackNotes
      capo = trackCapo
      hasPositionInfo = trackHasPositionInfo
      break
    }
  }

  if (noteCount === 0) throw new Error('This Guitar Pro file has no playable notes.')

  const first = masterBars[0]
  const last = masterBars[masterBars.length - 1]
  const endTicks = last.start + last.calculateDuration()
  const bpm = Math.round((score.tempo || first.tempoAutomations[0]?.value || 120) * 10) / 10
  const duration = Math.round(((endTicks / 960) * (60 / bpm)) * 10) / 10
  const activeTicks = difficultyState.lastTick - difficultyState.firstTick
  const difficultySeconds =
    Number.isFinite(difficultyState.firstTick) && activeTicks > 0
      ? (activeTicks / 960) * (60 / bpm)
      : 0
  const difficulty = difficultyFromGroups(difficultyState, difficultySeconds)
  const keyName = GP_KEY_NAMES[first.keySignature] ?? 'C'
  const scale = first.keySignatureType === 1 ? 'minor' : 'major'
  const timeSignature = `${first.timeSignatureNumerator}/${first.timeSignatureDenominator}`

  return {
    bpm,
    duration,
    key: `${keyName} ${scale}`,
    timeSignature,
    noteCount,
    difficultyStars: difficulty.stars,
    hasPositionInfo,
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
    difficultyStars: difficultyFromMidi(midi).stars,
    hasPositionInfo: false,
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

function candidateMidiFolders(): string[] {
  const home = app.getPath('home')
  return [
    join(home, 'Documents', 'Fretline'),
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

const demoDifficultyCache = new Map<string, DifficultyResult>()

async function demoDifficulty(file: string): Promise<DifficultyResult | null> {
  const cached = demoDifficultyCache.get(file)
  if (cached) return cached
  try {
    const data = await fs.readFile(join(demosDir(), file))
    const result = difficultyFromMidi(new Midi(new Uint8Array(data)))
    demoDifficultyCache.set(file, result)
    return result
  } catch {
    return null
  }
}

async function ensureMetadata(entry: LibraryEntry): Promise<LibraryEntry> {
  if (entry.difficultyStars && entry.hasPositionInfo !== undefined) return entry

  const filePath =
    entry.autoSynced && entry.sourcePath
      ? entry.sourcePath
      : storedImportPath(entry.id, entry.fileName)
  if (!existsSync(filePath)) return entry

  try {
    const inspection = await inspectFile(filePath)
    return {
      ...entry,
      difficultyStars: inspection.difficultyStars ?? entry.difficultyStars,
      hasPositionInfo: inspection.hasPositionInfo ?? entry.hasPositionInfo ?? false
    }
  } catch {
    return entry
  }
}

async function buildLibraryEntries(store: StoredLibrary): Promise<LibraryEntry[]> {
  const demos = await readDemoManifest()
  const demoEntries: LibraryEntry[] = await Promise.all(
    demos.map(async (demo): Promise<LibraryEntry> => ({
      id: demo.id,
      kind: 'demo',
      title: demo.title,
      subtitle: demo.subtitle,
      difficultyStars: (await demoDifficulty(demo.file))?.stars,
      description: demo.description,
      bpm: demo.bpm,
      key: demo.key,
      timeSignature: demo.timeSignature,
      format: 'midi',
      hasPositionInfo: false,
      instrumentHint: 'guitar'
    }))
  )

  store.imports = await Promise.all(store.imports.map(ensureMetadata))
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
      if (
        prior &&
        prior.difficultyStars &&
        prior.hasPositionInfo !== undefined &&
        prior.metadataVersion === LIBRARY_METADATA_VERSION &&
        prior.fileSize === stat.size &&
        prior.fileMtimeMs === stat.mtimeMs
      ) {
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
        metadataVersion: LIBRARY_METADATA_VERSION,
        fileSize: stat.size,
        fileMtimeMs: stat.mtimeMs,
        importedAt: prior?.importedAt ?? Date.now(),
        description: isGuitarPro
          ? ''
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
  const entries = await buildLibraryEntries(store)
  await writeStore(store)

  return {
    entries,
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
    metadataVersion: LIBRARY_METADATA_VERSION,
    description: isGuitarPro ? '' : 'Your imported MIDI arrangement.',
    ...info
  }

  const store = await readStore()
  store.imports = [entry, ...store.imports]
  await writeStore(store)
  return entry
}

function registerIpc(): void {
  ipcMain.handle('app:info', (): { name: string; version: string } => ({
    name: app.getName(),
    version: app.getVersion()
  }))

  ipcMain.handle('library:list', async (): Promise<LibraryEntry[]> => {
    const store = await readStore()
    store.imports = store.imports.filter((entry) =>
      entry.autoSynced && entry.sourcePath
        ? existsSync(entry.sourcePath)
        : existsSync(storedImportPath(entry.id, entry.fileName))
    )
    const missingMetadata = store.imports.some(
      (entry) => !entry.difficultyStars || entry.hasPositionInfo === undefined
    )
    const entries = await buildLibraryEntries(store)
    if (missingMetadata) await writeStore(store)
    return entries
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
    app.setAboutPanelOptions({
      applicationName: 'Fretline',
      applicationVersion: app.getVersion(),
      copyright: 'Copyright © 2026 Fretline'
    })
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
