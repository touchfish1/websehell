import { create } from 'zustand'
import type { SchemaInfo, TableInfo, ColumnInfo } from 'shared/types'
import { api } from '../lib/api'

interface DBExplorerState {
  databases: SchemaInfo[]
  tables: TableInfo[]
  columns: ColumnInfo[]
  loadingDatabases: boolean
  loadingTables: boolean
  loadingColumns: boolean
  selectedDatabase: string | null
  selectedTable: string | null
  expandedDatabases: Record<string, boolean>
  connectedIds: Record<string, boolean>

  fetchDatabases: (connectionId: string) => Promise<void>
  fetchTables: (connectionId: string, database: string) => Promise<void>
  fetchColumns: (connectionId: string, database: string, table: string) => Promise<void>
  setSelectedDatabase: (db: string | null) => void
  setSelectedTable: (tbl: string | null) => void
  toggleDatabase: (db: string) => void
  setConnected: (id: string, connected: boolean) => void
  reset: () => void
}

export const useDBExplorerStore = create<DBExplorerState>((set, get) => ({
  databases: [],
  tables: [],
  columns: [],
  loadingDatabases: false,
  loadingTables: false,
  loadingColumns: false,
  selectedDatabase: null,
  selectedTable: null,
  expandedDatabases: {},
  connectedIds: {},

  fetchDatabases: async (connectionId: string) => {
    set({ loadingDatabases: true })
    try {
      const databases = await api.getSchemas(connectionId)
      set({ databases, loadingDatabases: false })
    } catch {
      set({ loadingDatabases: false })
    }
  },

  fetchTables: async (connectionId: string, database: string) => {
    set({ loadingTables: true, selectedDatabase: database })
    try {
      const tables = await api.getTables(connectionId, database)
      set({ tables, loadingTables: false })
    } catch {
      set({ tables: [], loadingTables: false })
    }
  },

  fetchColumns: async (connectionId: string, database: string, table: string) => {
    set({ loadingColumns: true, selectedTable: table })
    try {
      const columns = await api.getColumns(connectionId, database, table)
      set({ columns, loadingColumns: false })
    } catch {
      set({ columns: [], loadingColumns: false })
    }
  },

  setSelectedDatabase: (db) => set({ selectedDatabase: db, tables: [], columns: [], selectedTable: null }),
  setSelectedTable: (tbl) => set({ selectedTable: tbl }),
  toggleDatabase: (db) => set((s) => ({ expandedDatabases: { ...s.expandedDatabases, [db]: !s.expandedDatabases[db] } })),
  setConnected: (id, connected) => set((s) => ({ connectedIds: { ...s.connectedIds, [id]: connected } })),
  reset: () => set({ databases: [], tables: [], columns: [], selectedDatabase: null, selectedTable: null, loadingDatabases: false, loadingTables: false, loadingColumns: false }),
}))
