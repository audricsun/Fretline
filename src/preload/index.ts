import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { GuitarCoachApi } from '../shared/types'

const api: GuitarCoachApi = {
  app: {
    info: () => ipcRenderer.invoke('app:info')
  },
  library: {
    list: () => ipcRenderer.invoke('library:list'),
    read: (id: string) => ipcRenderer.invoke('library:read', id),
    importDialog: () => ipcRenderer.invoke('library:importDialog'),
    importPath: (filePath: string) => ipcRenderer.invoke('library:importPath', filePath),
    remove: (id: string) => ipcRenderer.invoke('library:remove', id),
    folder: () => ipcRenderer.invoke('library:folder'),
    rescan: () => ipcRenderer.invoke('library:rescan'),
    chooseFolder: () => ipcRenderer.invoke('library:chooseFolder'),
    openFolder: () => ipcRenderer.invoke('library:openFolder')
  },
  media: {
    requestMicrophone: () => ipcRenderer.invoke('media:requestMicrophone')
  },
  pathForFile: (file: File) => webUtils.getPathForFile(file),
  platform: process.platform
}

if (process.contextIsolated) {
  contextBridge.exposeInMainWorld('api', api)
} else {
  // @ts-expect-error fallback for non-isolated contexts
  window.api = api
}
