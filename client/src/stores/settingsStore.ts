import { create } from 'zustand'
import type { AppSettings } from 'shared/types'
import { api } from '../lib/api'

interface SettingsState extends AppSettings {
  loaded: boolean
  fetch: () => Promise<void>
  update: (settings: Partial<AppSettings>) => Promise<void>
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  theme: 'dark',
  fontSize: 14,
  fontFamily: 'Menlo, Monaco, monospace',
  keepAliveInterval: 10000,
  terminalTheme: 'github-dark',
  loaded: false,

  fetch: async () => {
    try {
      const settings = await api.getSettings()
      set({ ...settings, loaded: true })
      applyTheme(settings.theme)
    } catch { set({ loaded: true }) }
  },

  update: async (partial) => {
    const current = get()
    const updated = { ...current, ...partial }
    set(updated)
    applyTheme(updated.theme)
    await api.updateSettings(partial)
  },
}))

function applyTheme(theme: string) {
  document.documentElement.classList.toggle('dark', theme === 'dark')
  document.documentElement.classList.toggle('light', theme !== 'dark')
}
