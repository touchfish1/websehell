import { create } from 'zustand'
import type { Connection, DatabaseConnection } from 'shared/types'
import { api } from '../lib/api'

interface ConnectionState {
  connections: Connection[]
  dbConnections: DatabaseConnection[]
  fetchConnections: () => Promise<void>
  fetchDBConnections: () => Promise<void>
  deleteConnection: (id: string) => Promise<void>
}

export const useConnectionStore = create<ConnectionState>((set) => ({
  connections: [],
  dbConnections: [],
  fetchConnections: async () => {
    const connections = await api.getConnections()
    set({ connections })
  },
  fetchDBConnections: async () => {
    const dbConnections = await api.getDBConnections()
    set({ dbConnections })
  },
  deleteConnection: async (id: string) => {
    await api.deleteConnection(id)
    set((s) => ({ connections: s.connections.filter(c => c.id !== id) }))
    // Also refresh from server to ensure consistency
    try {
      const connections = await api.getConnections()
      set({ connections })
    } catch {}
  },
}))
