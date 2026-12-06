import { convertFileSrc, invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { getCurrentWebview } from '@tauri-apps/api/webview'
import type {
  AppInfo,
  FileDropHandlers,
  GuitarCoachApi,
  LibraryEntry,
  LibrarySyncResult,
  MidiFolderInfo,
  UpdateChannel,
  UpdateInfo,
  UpdateProgress
} from '../../../shared/types'

function detectPlatform(): NodeJS.Platform {
  const agent = navigator.userAgent
  const platform = navigator.platform
  if (/Mac/i.test(platform) || /Mac OS X/i.test(agent)) return 'darwin'
  if (/Win/i.test(platform) || /Windows/i.test(agent)) return 'win32'
  return 'linux'
}

async function readTrack(id: string): Promise<Uint8Array> {
  const body = await invoke<ArrayBuffer | number[]>('library_read', { id })
  return body instanceof ArrayBuffer ? new Uint8Array(body) : new Uint8Array(body)
}

/**
 * The renderer's whole desktop boundary. These are Tauri commands handled by
 * the Rust core in `src-tauri/`.
 */
export const desktop: GuitarCoachApi = {
  app: {
    info: () => invoke<AppInfo>('app_info'),
    legacySettings: () => invoke<string | null>('legacy_settings')
  },
  library: {
    list: () => invoke<LibraryEntry[]>('library_list'),
    read: readTrack,
    importDialog: () => invoke<LibraryEntry | null>('library_import_dialog'),
    importPath: (filePath: string) => invoke<LibraryEntry>('library_import_path', { filePath }),
    remove: (id: string) => invoke<void>('library_remove', { id }),
    folder: () => invoke<MidiFolderInfo>('library_folder'),
    rescan: () => invoke<LibrarySyncResult>('library_rescan'),
    chooseFolder: () => invoke<LibrarySyncResult | null>('library_choose_folder'),
    openFolder: () => invoke<void>('library_open_folder')
  },
  media: {
    requestMicrophone: () => invoke<boolean>('media_request_microphone')
  },
  resourceUrl: async (relative: string) =>
    convertFileSrc(await invoke<string>('resource_path', { relative })),
  updater: {
    check: () => invoke<UpdateInfo | null>('updater_check'),
    channel: () => invoke<UpdateChannel>('updater_channel'),
    setChannel: (channel: UpdateChannel) => invoke<void>('updater_set_channel', { channel }),
    downloadAndInstall: async (onProgress) => {
      const unlisten = await listen<UpdateProgress>('update:progress', (event) => {
        onProgress?.(event.payload)
      })
      try {
        await invoke<void>('updater_download_and_install')
      } finally {
        unlisten()
      }
    },
    restart: () => invoke<void>('updater_restart')
  },
  onFileDrop: async (handlers: FileDropHandlers) => {
    try {
      return await getCurrentWebview().onDragDropEvent((event) => {
        const payload = event.payload
        if (payload.type === 'enter' || payload.type === 'over') {
          handlers.onEnter?.()
        } else if (payload.type === 'leave') {
          handlers.onLeave?.()
        } else if (payload.type === 'drop') {
          handlers.onDrop(payload.paths)
        }
      })
    } catch {
      return () => undefined
    }
  },
  platform: detectPlatform()
}
