import { create } from 'zustand'

interface UIState {
  sidebarCollapsed: boolean
  collapsedGroups: Record<string, boolean>
  searchQuery: string
  toggleSidebar: () => void
  toggleGroup: (groupName: string) => void
  setSearchQuery: (query: string) => void
}

export const useUIStore = create<UIState>((set, get) => ({
  sidebarCollapsed: false,
  collapsedGroups: {},
  searchQuery: '',
  toggleSidebar: () => set({ sidebarCollapsed: !get().sidebarCollapsed }),
  toggleGroup: (groupName) => set({
    collapsedGroups: { ...get().collapsedGroups, [groupName]: !get().collapsedGroups[groupName] }
  }),
  setSearchQuery: (query) => set({ searchQuery: query }),
}))
