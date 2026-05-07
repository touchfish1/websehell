import { create } from 'zustand'
import type { Connection } from 'shared/types'
import { api } from '../lib/api'

interface ConnectionState {
  connections: Connection[]
  loading: boolean
  error: string | null
  fetchConnections: () => Promise<void>
  deleteConnection: (id: string) => Promise<void>
}

export const useConnectionStore = create<ConnectionState>((set, get) => ({
  connections: [],
  loading: false,
  error: null,

  fetchConnections: async () => {
    set({ loading: true, error: null })
    try {
      const connections = await api.getConnections()
      set({ connections, loading: false })
    } catch (err: any) {
      set({ error: err.message, loading: false })
    }
  },

  deleteConnection: async (id) => {
    try {
      await api.deleteConnection(id)
      set({ connections: get().connections.filter(c => c.id !== id) })
    } catch (err: any) {
      set({ error: err.message })
    }
  },
}))
