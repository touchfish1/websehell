import { create } from 'zustand'
import { api } from '../lib/api'
import type { SFTPEntry } from 'shared/types'

interface SFTPState {
  connected: boolean
  connecting: boolean
  currentPath: string
  entries: SFTPEntry[]
  loading: boolean
  error: string | null
  expandedDirs: Record<string, boolean>
  dirCache: Record<string, SFTPEntry[]>
  editingFile: { path: string; filename: string } | null

  connect: (id: string) => Promise<void>
  disconnect: (id: string) => Promise<void>
  checkStatus: (id: string) => Promise<void>
  listDir: (id: string, dirPath: string) => Promise<void>
  navigateTo: (id: string, dirPath: string) => Promise<void>
  refresh: (id: string) => Promise<void>
  toggleDir: (id: string, dirPath: string) => Promise<void>
  setEditingFile: (file: { path: string; filename: string } | null) => void
  reset: () => void
}

export const useSFTPStore = create<SFTPState>((set, get) => ({
  connected: false,
  connecting: false,
  currentPath: '/',
  entries: [],
  loading: false,
  error: null,
  expandedDirs: {},
  dirCache: {},
  editingFile: null,

  connect: async (id: string) => {
    set({ connecting: true, error: null })
    try {
      await api.sftpConnect(id)
      set({ connected: true, connecting: false, currentPath: '/' })
      await get().listDir(id, '/')
    } catch (err: any) {
      set({ connecting: false, error: err.message })
    }
  },

  disconnect: async (id: string) => {
    try {
      await api.sftpDisconnect(id)
    } catch { /* ignore */ }
    set({ connected: false, currentPath: '/', entries: [], expandedDirs: {}, dirCache: {}, editingFile: null })
  },

  checkStatus: async (id: string) => {
    try {
      const res = await api.sftpStatus(id)
      set({ connected: res.connected })
    } catch {
      set({ connected: false })
    }
  },

  listDir: async (id: string, dirPath: string) => {
    set({ loading: true, error: null })
    try {
      const result = await api.sftpListDir(id, dirPath)
      const sorted = [...result.entries].sort((a, b) => {
        if (a.attrs.isDirectory !== b.attrs.isDirectory) {
          return a.attrs.isDirectory ? -1 : 1
        }
        return a.filename.localeCompare(b.filename)
      })
      set({
        entries: sorted,
        currentPath: result.path,
        loading: false,
        dirCache: { ...get().dirCache, [dirPath]: sorted },
      })
    } catch (err: any) {
      set({ loading: false, error: err.message })
    }
  },

  navigateTo: async (id: string, dirPath: string) => {
    await get().listDir(id, dirPath)
  },

  refresh: async (id: string) => {
    const { currentPath } = get()
    await get().listDir(id, currentPath)
  },

  toggleDir: async (id: string, dirPath: string) => {
    const { expandedDirs, dirCache } = get()
    const isExpanded = expandedDirs[dirPath]
    if (!isExpanded && !dirCache[dirPath]) {
      try {
        const result = await api.sftpListDir(id, dirPath)
        set({
          dirCache: { ...dirCache, [dirPath]: result.entries },
          expandedDirs: { ...expandedDirs, [dirPath]: true },
        })
      } catch { /* ignore */ }
    } else {
      set({ expandedDirs: { ...expandedDirs, [dirPath]: !isExpanded } })
    }
  },

  setEditingFile: (file) => set({ editingFile: file }),
  reset: () => set({
    connected: false,
    connecting: false,
    currentPath: '/',
    entries: [],
    loading: false,
    error: null,
    expandedDirs: {},
    dirCache: {},
    editingFile: null,
  }),
}))
