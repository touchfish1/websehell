import { create } from 'zustand'

interface TerminalTab {
  connectionId: string
  title: string
  status: 'connecting' | 'connected' | 'disconnected'
}

interface TerminalState {
  tabs: TerminalTab[]
  activeTabId: string | null
  openTab: (connectionId: string, title: string) => void
  closeTab: (connectionId: string) => void
  setActiveTab: (connectionId: string) => void
  setTabStatus: (connectionId: string, status: TerminalTab['status']) => void
}

export const useTerminalStore = create<TerminalState>((set, get) => ({
  tabs: [],
  activeTabId: null,

  openTab: (connectionId, title) => {
    const exists = get().tabs.find(t => t.connectionId === connectionId)
    if (exists) {
      set({ activeTabId: connectionId })
      return
    }
    const tab: TerminalTab = { connectionId, title, status: 'connecting' }
    set({ tabs: [...get().tabs, tab], activeTabId: connectionId })
  },

  closeTab: (connectionId) => {
    const tabs = get().tabs.filter(t => t.connectionId !== connectionId)
    const activeTabId = get().activeTabId === connectionId
      ? (tabs[tabs.length - 1]?.connectionId ?? null)
      : get().activeTabId
    set({ tabs, activeTabId })
  },

  setActiveTab: (connectionId) => set({ activeTabId: connectionId }),

  setTabStatus: (connectionId, status) => {
    set({ tabs: get().tabs.map(t => t.connectionId === connectionId ? { ...t, status } : t) })
  },
}))
