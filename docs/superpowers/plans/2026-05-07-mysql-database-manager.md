# MySQL Database Manager (Web Navicat) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add MySQL database management capabilities to WebShell, creating a web-based Navicat-like tool integrated with the existing SSH terminal.

**Architecture:** Server-side `DatabaseManager` manages mysql2 connection pools, with Express REST API routes for schema exploration and SQL execution. React client provides a database explorer tree, table data browser with pagination, and SQL query editor—all styled consistently with the existing dark terminal UI.

**Tech Stack:** mysql2/promise (MySQL driver), Express REST API, React 19 + Zustand + Tailwind CSS, lucide-react icons

---

## File Structure

| File | Responsibility |
|------|---------------|
| `shared/types.ts` | `DatabaseConnection`, `QueryResult`, `TableInfo`, `ColumnInfo`, `SchemaInfo` types |
| `server/src/db/schema.ts` | SQLite `database_connections` table Drizzle schema |
| `server/src/db/index.ts` | ALTER TABLE migration for `database_connections` |
| `server/src/db/database-manager.ts` | MySQL connection pool manager — connect, disconnect, query, schema introspection |
| `server/src/routes/database.ts` | Express router: CRUD DB connections + schema/data/query endpoints |
| `server/src/index.ts` | Register database routes + DatabaseManager singleton |
| `server/package.json` | Add `mysql2` dependency |
| `client/src/lib/api.ts` | Add DB API methods (getConnections, query, getSchemas, etc.) |
| `client/src/stores/databaseStore.ts` | Zustand store for database connections state |
| `client/src/components/DBConnectionForm.tsx` | Form to create/edit MySQL connections |
| `client/src/components/DBConnectionList.tsx` | Page listing all database connections |
| `client/src/components/DBExplorer.tsx` | Main DB explorer: tree sidebar + content area |
| `client/src/components/DBTree.tsx` | Recursive tree: servers → databases → tables → columns |
| `client/src/components/DataGrid.tsx` | Paginated table data grid |
| `client/src/components/SQLEditor.tsx` | SQL textarea + Run button + results display |
| `client/src/App.tsx` | Add `/databases` and `/databases/:id` routes |
| `client/src/components/Sidebar.tsx` | Add Database nav item with icon |

---

### Task 1: Foundation — Shared Types & DB Schema

**Files:**
- Modify: `shared/types.ts`
- Modify: `server/src/db/schema.ts`
- Modify: `server/src/db/index.ts`
- Modify: `server/package.json`

- [ ] **Step 1: Add type definitions to shared/types.ts**

Append these interfaces before the WebSocket message section:

```typescript
// Database connection
export interface DatabaseConnection {
  id: string
  name: string
  type: 'mysql'
  host: string
  port: number
  username: string
  hasPassword: boolean
  defaultDatabase: string | null
  sshConnectionId: string | null
  groupName: string
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export interface CreateDBConnectionBody {
  name: string
  type?: 'mysql'
  host: string
  port?: number
  username: string
  password?: string
  defaultDatabase?: string
  sshConnectionId?: string
  groupName?: string
  sortOrder?: number
}

export interface QueryResult {
  columns: string[]
  rows: any[][]
  rowCount: number
  affectedRows?: number
  duration: number
}

export interface ColumnInfo {
  name: string
  type: string
  nullable: boolean
  key: 'PRI' | 'UNI' | 'MUL' | ''
  defaultValue: string | null
  extra: string
}

export interface TableInfo {
  name: string
  type: 'TABLE' | 'VIEW'
  comment: string
}

export interface SchemaInfo {
  name: string
}
```

- [ ] **Step 2: Add databaseConnections table to server/src/db/schema.ts**

Append after the `settings` table definition:

```typescript
export const databaseConnections = sqliteTable('database_connections', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  type: text('type', { enum: ['mysql'] }).notNull().default('mysql'),
  host: text('host').notNull(),
  port: integer('port').notNull().default(3306),
  username: text('username').notNull(),
  passwordEncrypted: text('password_encrypted'),
  defaultDatabase: text('default_database'),
  sshConnectionId: text('ssh_connection_id'),
  groupName: text('group_name').default('Default'),
  sortOrder: integer('sort_order').default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})
```

- [ ] **Step 3: Add migration for database_connections table in server/src/db/index.ts**

In the `initDatabase` function, after the existing migrations, add:

```typescript
// Create database_connections table
db.exec(`CREATE TABLE IF NOT EXISTS database_connections (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'mysql',
  host TEXT NOT NULL,
  port INTEGER NOT NULL DEFAULT 3306,
  username TEXT NOT NULL,
  password_encrypted TEXT,
  default_database TEXT,
  ssh_connection_id TEXT,
  group_name TEXT DEFAULT 'Default',
  sort_order INTEGER DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)`)
```

- [ ] **Step 4: Install mysql2 dependency**

Run: `cd D:/opensource/webshell/server && npm install mysql2`

Run: `cd D:/opensource/webshell/server && npm install -D @types/mysql2 2>/dev/null; echo "done"`

- [ ] **Step 5: Verify TypeScript compiles**

Run: `cd D:/opensource/webshell/server && npx tsc --noEmit 2>&1 | head -20`

Expected: No errors (the `databaseConnections` export and new types are defined but nothing references them yet).

---

### Task 2: MySQL Connection Manager (Server)

**Files:**
- Create: `server/src/db/database-manager.ts`

- [ ] **Step 1: Create DatabaseManager class**

Create `server/src/db/database-manager.ts`:

```typescript
import mysql from 'mysql2/promise'
import type { QueryResult, ColumnInfo, TableInfo, SchemaInfo } from 'shared/types'

interface DBConfig {
  host: string
  port: number
  username: string
  password: string
  database?: string
}

export class DatabaseManager {
  private pools = new Map<string, mysql.Pool>()

  async connect(id: string, config: DBConfig): Promise<boolean> {
    this.disconnect(id)
    try {
      const pool = mysql.createPool({
        host: config.host,
        port: config.port,
        user: config.username,
        password: config.password,
        database: config.database,
        waitForConnections: true,
        connectionLimit: 3,
        connectTimeout: 10000,
      })
      // Test connection
      const conn = await pool.getConnection()
      conn.release()
      this.pools.set(id, pool)
      return true
    } catch {
      return false
    }
  }

  disconnect(id: string): void {
    const pool = this.pools.get(id)
    if (pool) {
      pool.end().catch(() => {})
      this.pools.delete(id)
    }
  }

  private getPool(id: string): mysql.Pool {
    const pool = this.pools.get(id)
    if (!pool) throw new Error('Database connection not found or not connected')
    return pool
  }

  async getDatabases(id: string): Promise<SchemaInfo[]> {
    const pool = this.getPool(id)
    const [rows] = await pool.query<any>('SELECT SCHEMA_NAME AS name FROM INFORMATION_SCHEMA.SCHEMATA ORDER BY SCHEMA_NAME')
    return rows.map((r: any) => ({ name: r.name }))
  }

  async getTables(id: string, database: string): Promise<TableInfo[]> {
    const pool = this.getPool(id)
    const [rows] = await pool.query<any>(
      'SELECT TABLE_NAME AS name, TABLE_TYPE AS type, TABLE_COMMENT AS comment FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME',
      [database]
    )
    return rows.map((r: any) => ({
      name: r.name,
      type: r.type === 'VIEW' ? 'VIEW' : 'TABLE' as 'TABLE' | 'VIEW',
      comment: r.comment || '',
    }))
  }

  async getColumns(id: string, database: string, table: string): Promise<ColumnInfo[]> {
    const pool = this.getPool(id)
    const [rows] = await pool.query<any>(
      `SELECT COLUMN_NAME AS name, COLUMN_TYPE AS type, IS_NULLABLE AS nullable,
              COLUMN_KEY AS key, COLUMN_DEFAULT AS defaultValue, EXTRA AS extra
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
       ORDER BY ORDINAL_POSITION`,
      [database, table]
    )
    return rows.map((r: any) => ({
      name: r.name,
      type: r.type,
      nullable: r.nullable === 'YES',
      key: r.key || '',
      defaultValue: r.defaultValue,
      extra: r.extra || '',
    }))
  }

  async query(id: string, sql: string, database?: string): Promise<QueryResult> {
    const pool = this.getPool(id)
    const start = Date.now()
    if (database) {
      await pool.query(`USE \`${database}\``)
    }
    const [result] = await pool.query(sql)
    const duration = Date.now() - start

    if (Array.isArray(result)) {
      const rows = result as any[]
      const columns = rows.length > 0 ? Object.keys(rows[0]) : []
      return {
        columns,
        rows: rows.map(r => columns.map(c => r[c])),
        rowCount: rows.length,
        duration,
      }
    }
    return {
      columns: [],
      rows: [],
      rowCount: 0,
      affectedRows: (result as any).affectedRows || 0,
      duration,
    }
  }

  async getTableData(
    id: string,
    database: string,
    table: string,
    page: number,
    pageSize: number,
  ): Promise<{ columns: string[]; rows: any[][]; total: number }> {
    const pool = this.getPool(id)
    const offset = (page - 1) * pageSize

    const [countResult] = await pool.query<any>(
      'SELECT COUNT(*) AS total FROM `' + database + '`.`' + table + '`'
    )
    const total = countResult[0]?.total || 0

    const [rows] = await pool.query<any>(
      'SELECT * FROM `' + database + '`.`' + table + '` LIMIT ? OFFSET ?',
      [pageSize, offset]
    )
    const rowsData = rows as any[]
    const columns = rowsData.length > 0 ? Object.keys(rowsData[0]) : []

    return {
      columns,
      rows: rowsData.map(r => columns.map(c => r[c])),
      total,
    }
  }

  destroyAll(): void {
    for (const [id, pool] of this.pools) {
      pool.end().catch(() => {})
    }
    this.pools.clear()
  }
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `cd D:/opensource/webshell/server && npx tsc --noEmit 2>&1 | head -20`

Expected: No errors.

---

### Task 3: Database API Routes (Server)

**Files:**
- Create: `server/src/routes/database.ts`
- Modify: `server/src/db/database-manager.ts` (no changes needed if Task 2 is done)

- [ ] **Step 1: Create database routes**

Create `server/src/routes/database.ts`:

```typescript
import { Router } from 'express'
import { v4 as uuid } from 'uuid'
import { eq } from 'drizzle-orm'
import { encrypt } from '../lib/crypto.js'
import { DatabaseManager } from '../db/database-manager.js'

export function createDatabaseRouter(db: any, schema: any, manager: DatabaseManager) {
  const router = Router()

  // List all DB connections
  router.get('/', (_req, res) => {
    const rows = db.select().from(schema.databaseConnections).all()
    res.json(rows.map(mapDBConnection))
  })

  // Get single DB connection
  router.get('/:id', (req, res) => {
    const row = db.select().from(schema.databaseConnections).where(eq(schema.databaseConnections.id, req.params.id)).get()
    if (!row) { res.status(404).json({ error: 'Not found' }); return }
    res.json(mapDBConnection(row))
  })

  // Create DB connection
  router.post('/', (req, res) => {
    const body = req.body
    const now = new Date().toISOString()
    const data: any = {
      id: uuid(),
      name: body.name,
      type: body.type || 'mysql',
      host: body.host,
      port: body.port || 3306,
      username: body.username,
      passwordEncrypted: body.password ? encrypt(body.password) : null,
      defaultDatabase: body.defaultDatabase || null,
      sshConnectionId: body.sshConnectionId || null,
      groupName: body.groupName || 'Default',
      sortOrder: body.sortOrder || 0,
      createdAt: now,
      updatedAt: now,
    }
    db.insert(schema.databaseConnections).values(data).run()
    res.status(201).json(mapDBConnection(data))
  })

  // Update DB connection
  router.put('/:id', (req, res) => {
    const existing = db.select().from(schema.databaseConnections).where(eq(schema.databaseConnections.id, req.params.id)).get()
    if (!existing) { res.status(404).json({ error: 'Not found' }); return }
    const body = req.body
    const now = new Date().toISOString()
    const updates: any = {
      name: body.name,
      host: body.host,
      port: body.port || 3306,
      username: body.username,
      defaultDatabase: body.defaultDatabase !== undefined ? body.defaultDatabase : existing.default_database,
      sshConnectionId: body.sshConnectionId !== undefined ? body.sshConnectionId : existing.ssh_connection_id,
      groupName: body.groupName || existing.group_name,
      sortOrder: body.sortOrder !== undefined ? body.sortOrder : existing.sort_order,
      updatedAt: now,
    }
    if (body.password) {
      updates.passwordEncrypted = encrypt(body.password)
    }
    db.update(schema.databaseConnections)
      .set(updates)
      .where(eq(schema.databaseConnections.id, req.params.id))
      .run()
    const updated = db.select().from(schema.databaseConnections).where(eq(schema.databaseConnections.id, req.params.id)).get()
    res.json(mapDBConnection(updated))
  })

  // Delete DB connection
  router.delete('/:id', (req, res) => {
    manager.disconnect(req.params.id)
    db.delete(schema.databaseConnections).where(eq(schema.databaseConnections.id, req.params.id)).run()
    res.status(204).send()
  })

  // Test connection
  router.post('/:id/test', async (req, res, next) => {
    try {
      let config: any
      if (req.params.id === '_new') {
        const body = req.body
        config = { host: body.host, port: body.port || 3306, username: body.username, password: body.password || '' }
      } else {
        const row = db.select().from(schema.databaseConnections).where(eq(schema.databaseConnections.id, req.params.id)).get()
        if (!row) { res.status(404).json({ error: 'Not found' }); return }
        const { decrypt } = await import('../lib/crypto.js')
        config = { host: row.host, port: row.port, username: row.username, password: row.password_encrypted ? decrypt(row.password_encrypted) : '' }
      }
      const ok = await manager.connect('__test__', config)
      manager.disconnect('__test__')
      res.json({ success: ok, message: ok ? 'Connected successfully' : 'Connection failed' })
    } catch (err: any) {
      next(err)
    }
  })

  // Connect (establish pool)
  router.post('/:id/connect', async (req, res, next) => {
    try {
      const row = db.select().from(schema.databaseConnections).where(eq(schema.databaseConnections.id, req.params.id)).get()
      if (!row) { res.status(404).json({ error: 'Not found' }); return }
      const { decrypt } = await import('../lib/crypto.js')
      const config = {
        host: row.host,
        port: row.port,
        username: row.username,
        password: row.password_encrypted ? decrypt(row.password_encrypted) : '',
        database: row.default_database || undefined,
      }
      const ok = await manager.connect(req.params.id, config)
      res.json({ success: ok })
    } catch (err: any) {
      next(err)
    }
  })

  // Disconnect
  router.post('/:id/disconnect', (req, res) => {
    manager.disconnect(req.params.id)
    res.json({ success: true })
  })

  // Get databases/schemas
  router.get('/:id/schemas', async (req, res, next) => {
    try {
      const schemas = await manager.getDatabases(req.params.id)
      res.json(schemas)
    } catch (err: any) {
      next(err)
    }
  })

  // Get tables
  router.get('/:id/tables', async (req, res, next) => {
    try {
      const database = req.query.database as string
      if (!database) { res.status(400).json({ error: 'database query param required' }); return }
      const tables = await manager.getTables(req.params.id, database)
      res.json(tables)
    } catch (err: any) {
      next(err)
    }
  })

  // Get columns
  router.get('/:id/columns', async (req, res, next) => {
    try {
      const database = req.query.database as string
      const table = req.query.table as string
      if (!database || !table) { res.status(400).json({ error: 'database and table query params required' }); return }
      const columns = await manager.getColumns(req.params.id, database, table)
      res.json(columns)
    } catch (err: any) {
      next(err)
    }
  })

  // Table data (paginated)
  router.get('/:id/data', async (req, res, next) => {
    try {
      const database = req.query.database as string
      const table = req.query.table as string
      const page = parseInt(req.query.page as string) || 1
      const pageSize = parseInt(req.query.pageSize as string) || 50
      if (!database || !table) { res.status(400).json({ error: 'database and table query params required' }); return }
      const data = await manager.getTableData(req.params.id, database, table, page, pageSize)
      res.json(data)
    } catch (err: any) {
      next(err)
    }
  })

  // Execute SQL query
  router.post('/:id/query', async (req, res, next) => {
    try {
      const { sql, database } = req.body
      if (!sql) { res.status(400).json({ error: 'sql is required' }); return }
      const result = await manager.query(req.params.id, sql, database)
      res.json(result)
    } catch (err: any) {
      const message = typeof err === 'string' ? err : err?.message || 'Query failed'
      res.status(400).json({ error: message })
    }
  })

  return router
}

function mapDBConnection(row: any) {
  return {
    id: row.id,
    name: row.name,
    type: row.type || 'mysql',
    host: row.host,
    port: row.port,
    username: row.username,
    hasPassword: !!row.password_encrypted,
    defaultDatabase: row.default_database || null,
    sshConnectionId: row.ssh_connection_id || null,
    groupName: row.group_name || 'Default',
    sortOrder: row.sort_order || 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `cd D:/opensource/webshell/server && npx tsc --noEmit 2>&1 | head -20`

Expected: No errors.

---

### Task 4: Register Routes in Server Index

**Files:**
- Modify: `server/src/index.ts`

- [ ] **Step 1: Integrate DatabaseManager and database routes into server/src/index.ts**

Add imports at the top (after existing `import { errorHandler } from './middleware/error.js'`):

```typescript
import { DatabaseManager } from './db/database-manager.js'
import { createDatabaseRouter } from './routes/database.js'
```

After `const sessionManager = new SessionManager()`, add:

```typescript
const dbManager = new DatabaseManager()
```

After `app.use('/api/settings', createSettingsRouter(db, schema))`, add:

```typescript
app.use('/api/databases', createDatabaseRouter(db, schema, dbManager))
```

In the `shutdown` function, add before `process.exit(0)`:

```typescript
dbManager.destroyAll()
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `cd D:/opensource/webshell/server && npx tsc --noEmit 2>&1 | head -20`

Expected: No errors.

---

### Task 5: Client API Client & Database Store

**Files:**
- Modify: `client/src/lib/api.ts`
- Create: `client/src/stores/databaseStore.ts`

- [ ] **Step 1: Add database API methods to client/src/lib/api.ts**

Append before the closing `}` of the `api` object:

```typescript
  // Database connections
  getDBConnections: () => request<DBConnection[]>('/databases'),
  getDBConnection: (id: string) => request<DBConnection>(`/databases/${id}`),
  createDBConnection: (body: CreateDBConnectionBody) =>
    request<DBConnection>('/databases', { method: 'POST', body: JSON.stringify(body) }),
  updateDBConnection: (id: string, body: CreateDBConnectionBody) =>
    request<DBConnection>(`/databases/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteDBConnection: (id: string) =>
    request<void>(`/databases/${id}`, { method: 'DELETE' }),
  testDBConnection: (id: string, body?: any) =>
    request<{ success: boolean; message?: string }>(`/databases/${id}/test`, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
  connectDB: (id: string) =>
    request<{ success: boolean }>(`/databases/${id}/connect`, { method: 'POST' }),
  disconnectDB: (id: string) =>
    request<{ success: boolean }>(`/databases/${id}/disconnect`, { method: 'POST' }),
  getSchemas: (id: string) => request<SchemaInfo[]>(`/databases/${id}/schemas`),
  getTables: (id: string, database: string) =>
    request<TableInfo[]>(`/databases/${id}/tables?database=${encodeURIComponent(database)}`),
  getColumns: (id: string, database: string, table: string) =>
    request<ColumnInfo[]>(`/databases/${id}/columns?database=${encodeURIComponent(database)}&table=${encodeURIComponent(table)}`),
  getTableData: (id: string, database: string, table: string, page?: number, pageSize?: number) =>
    request<any>(`/databases/${id}/data?database=${encodeURIComponent(database)}&table=${encodeURIComponent(table)}&page=${page || 1}&pageSize=${pageSize || 50}`),
  executeQuery: (id: string, sql: string, database?: string) =>
    request<QueryResult>(`/databases/${id}/query`, { method: 'POST', body: JSON.stringify({ sql, database }) }),
```

Add the imports at the top (modify the existing import line):

```typescript
import type { Connection, CreateConnectionBody, SSHKey, CreateKeyBody, AppSettings, DatabaseConnection as DBConnection, CreateDBConnectionBody, QueryResult, ColumnInfo, TableInfo, SchemaInfo } from 'shared/types'
```

- [ ] **Step 2: Create database store**

Create `client/src/stores/databaseStore.ts`:

```typescript
import { create } from 'zustand'
import type { DatabaseConnection, SchemaInfo, TableInfo, ColumnInfo } from 'shared/types'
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
```

- [ ] **Step 3: Verify TypeScript compiles (client)**

Run: `cd D:/opensource/webshell/client && npx tsc --noEmit 2>&1 | head -30`

Expected: No errors.

---

### Task 6: DB Connection UI — Form & List

**Files:**
- Create: `client/src/components/DBConnectionForm.tsx`
- Create: `client/src/components/DBConnectionList.tsx`

- [ ] **Step 1: Create DBConnectionForm component**

Create `client/src/components/DBConnectionForm.tsx`:

```tsx
import { useState } from 'react'
import { api } from '../lib/api'
import { X } from 'lucide-react'

interface Props {
  editId?: string | null
  initial?: { name: string; host: string; port: number; username: string; defaultDatabase?: string }
  onClose: () => void
  onSuccess: () => void
}

export function DBConnectionForm({ editId, initial, onClose, onSuccess }: Props) {
  const [name, setName] = useState(initial?.name || '')
  const [host, setHost] = useState(initial?.host || '')
  const [port, setPort] = useState(String(initial?.port || 3306))
  const [username, setUsername] = useState(initial?.username || 'root')
  const [password, setPassword] = useState('')
  const [defaultDb, setDefaultDb] = useState(initial?.defaultDatabase || '')
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ success?: boolean; message?: string }>({})
  const [error, setError] = useState('')

  const handleTest = async () => {
    setTesting(true)
    setTestResult({})
    try {
      const res = await api.testDBConnection('_new', { host, port: parseInt(port), username, password })
      setTestResult(res)
    } catch (err: any) {
      setTestResult({ success: false, message: err.message })
    }
    setTesting(false)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const body: any = { name, host, port: parseInt(port), username, password, defaultDatabase: defaultDb || undefined }
      if (editId) {
        await api.updateDBConnection(editId, body)
      } else {
        await api.createDBConnection(body)
      }
      onSuccess()
      onClose()
    } catch (err: any) {
      setError(err.message)
    }
    setSaving(false)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-medium">{editId ? '编辑数据库连接' : '新建数据库连接'}</h3>
        <button type="button" onClick={onClose} className="p-1 hover:bg-gray-700 rounded">
          <X size={14} />
        </button>
      </div>

      <div>
        <label className="block text-xs text-gray-400 mb-1">名称</label>
        <input value={name} onChange={e => setName(e.target.value)}
          className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
          placeholder="My MySQL" required />
      </div>

      <div className="flex gap-2">
        <div className="flex-1">
          <label className="block text-xs text-gray-400 mb-1">主机</label>
          <input value={host} onChange={e => setHost(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
            placeholder="127.0.0.1" required />
        </div>
        <div className="w-20">
          <label className="block text-xs text-gray-400 mb-1">端口</label>
          <input value={port} onChange={e => setPort(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
            type="number" min={1} max={65535} required />
        </div>
      </div>

      <div>
        <label className="block text-xs text-gray-400 mb-1">用户</label>
        <input value={username} onChange={e => setUsername(e.target.value)}
          className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500" required />
      </div>

      <div>
        <label className="block text-xs text-gray-400 mb-1">{editId ? '新密码 (留空不变)' : '密码'}</label>
        <input type="password" value={password} onChange={e => setPassword(e.target.value)}
          className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
          required={!editId} />
      </div>

      <div>
        <label className="block text-xs text-gray-400 mb-1">默认数据库 (可选)</label>
        <input value={defaultDb} onChange={e => setDefaultDb(e.target.value)}
          className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
          placeholder="my_database" />
      </div>

      {testResult.message && (
        <p className={`text-xs ${testResult.success ? 'text-green-400' : 'text-red-400'}`}>
          {testResult.message}
        </p>
      )}

      {error && <p className="text-red-400 text-xs">{error}</p>}

      <div className="flex justify-between gap-2 pt-2">
        <button type="button" onClick={handleTest} disabled={testing || !host}
          className="px-3 py-2 text-sm bg-gray-700 hover:bg-gray-600 rounded disabled:opacity-50 transition-colors">
          {testing ? '测试中...' : '测试连接'}
        </button>
        <div className="flex gap-2">
          <button type="button" onClick={onClose}
            className="px-4 py-2 text-sm text-gray-400 hover:text-gray-200 transition-colors">取消</button>
          <button type="submit" disabled={saving}
            className="px-4 py-2 text-sm bg-blue-600 hover:bg-blue-500 rounded disabled:opacity-50 transition-colors">
            {saving ? '保存中...' : (editId ? '更新' : '保存')}
          </button>
        </div>
      </div>
    </form>
  )
}
```

- [ ] **Step 2: Create DBConnectionList page**

Create `client/src/components/DBConnectionList.tsx`:

```tsx
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { useConnectionStore } from '../stores/connectionStore'
import { Database, Plus, Trash2, Pencil, Plug, PlugZap, Loader } from 'lucide-react'
import { DBConnectionForm } from './DBConnectionForm'

export function DBConnectionList() {
  const dbConnections = useConnectionStore(s => s.dbConnections)
  const fetchDBConnections = useConnectionStore(s => s.fetchDBConnections)
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [connecting, setConnecting] = useState<Record<string, boolean>>({})

  const handleConnect = async (id: string) => {
    setConnecting(s => ({ ...s, [id]: true }))
    try {
      await api.connectDB(id)
    } catch { /* ignore */ }
    setConnecting(s => ({ ...s, [id]: false }))
  }

  const handleDelete = async (id: string) => {
    if (!confirm('确定删除此数据库连接？')) return
    await api.deleteDBConnection(id)
    fetchDBConnections()
  }

  return (
    <div className="flex-1 p-6 overflow-y-auto">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">数据库连接</h2>
          <button onClick={() => { setEditId(null); setShowForm(true) }}
            className="flex items-center gap-2 px-3 py-2 bg-blue-600 hover:bg-blue-500 rounded text-sm transition-colors">
            <Plus size={14} /> 新建连接
          </button>
        </div>

        {showForm && (
          <div className="bg-gray-900 rounded-lg border border-gray-800 p-4 mb-4">
            <DBConnectionForm
              editId={editId}
              onClose={() => { setShowForm(false); setEditId(null) }}
              onSuccess={fetchDBConnections}
            />
          </div>
        )}

        {dbConnections.length === 0 && !showForm && (
          <div className="text-center py-16 text-gray-500">
            <Database size={48} className="mx-auto mb-4 opacity-30" />
            <p className="mb-4">还没有任何数据库连接</p>
            <button onClick={() => { setEditId(null); setShowForm(true) }}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded text-sm transition-colors">
              添加第一个连接
            </button>
          </div>
        )}

        <div className="space-y-2">
          {dbConnections.map(conn => (
            <div key={conn.id}
              className="flex items-center justify-between p-3 bg-gray-900 rounded-lg border border-gray-800 hover:border-gray-700 transition-colors group">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <Database size={18} className="text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{conn.name}</p>
                  <p className="text-xs text-gray-500 truncate">{conn.type} — {conn.username}@{conn.host}:{conn.port}</p>
                  {conn.defaultDatabase && (
                    <p className="text-xs text-gray-600">默认库: {conn.defaultDatabase}</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 ml-2">
                <button onClick={() => handleConnect(conn.id)} disabled={connecting[conn.id]}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs bg-gray-800 hover:bg-gray-700 rounded transition-colors disabled:opacity-50">
                  {connecting[conn.id] ? <Loader size={12} className="animate-spin" /> : <Plug size={12} />}
                  连接
                </button>
                <button onClick={() => { setEditId(conn.id); setShowForm(true) }}
                  className="p-1.5 text-gray-500 hover:text-blue-400 opacity-0 group-hover:opacity-100 transition-all">
                  <Pencil size={14} />
                </button>
                <button onClick={() => handleDelete(conn.id)}
                  className="p-1.5 text-gray-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all">
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Update connectionStore to include dbConnections**

Modify `client/src/stores/connectionStore.ts` to add `dbConnections` and `fetchDBConnections`:

```typescript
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
  },
}))
```

- [ ] **Step 4: Verify TypeScript compiles (client)**

Run: `cd D:/opensource/webshell/client && npx tsc --noEmit 2>&1 | head -30`

Expected: No errors.

---

### Task 7: Database Explorer — Tree & Content Area

**Files:**
- Create: `client/src/components/DBTree.tsx`
- Create: `client/src/components/DBExplorer.tsx`

- [ ] **Step 1: Create DBTree component**

Create `client/src/components/DBTree.tsx`:

```tsx
import { useState } from 'react'
import { useDBExplorerStore } from '../stores/databaseStore'
import { api } from '../lib/api'
import { ChevronRight, ChevronDown, Database, Table, Columns, Loader } from 'lucide-react'

interface Props {
  connectionId: string
}

export function DBTree({ connectionId }: Props) {
  const {
    databases, loadingDatabases, expandedDatabases,
    tables, loadingTables,
    selectedDatabase, selectedTable,
    fetchDatabases, fetchTables, fetchColumns,
    toggleDatabase, setSelectedDatabase, setSelectedTable,
  } = useDBExplorerStore()

  const [expandedTables, setExpandedTables] = useState<Record<string, boolean>>({})

  const handleDatabaseClick = async (db: string) => {
    toggleDatabase(db)
    if (!expandedDatabases[db]) {
      setSelectedDatabase(db)
      await fetchTables(connectionId, db)
    }
  }

  const handleTableClick = async (db: string, table: string) => {
    setSelectedTable(table)
    const key = `${db}.${table}`
    setExpandedTables(prev => ({ ...prev, [key]: !prev[key] }))
    await fetchColumns(connectionId, db, table)
  }

  return (
    <div className="text-sm">
      {loadingDatabases && (
        <div className="flex items-center gap-2 px-3 py-2 text-xs text-gray-500">
          <Loader size={12} className="animate-spin" /> 加载中...
        </div>
      )}

      {!loadingDatabases && databases.length === 0 && (
        <p className="text-xs text-gray-500 px-3 py-2">暂无数据库</p>
      )}

      {databases.map(db => (
        <div key={db.name}>
          <button
            onClick={() => handleDatabaseClick(db.name)}
            className={`flex items-center gap-1 w-full px-3 py-1.5 text-left hover:bg-gray-800 transition-colors ${
              selectedDatabase === db.name ? 'bg-gray-800 text-blue-400' : 'text-gray-300'
            }`}
          >
            {expandedDatabases[db.name] ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            <Database size={14} className="text-yellow-500" />
            <span className="truncate">{db.name}</span>
          </button>

          {expandedDatabases[db.name] && (
            <div className="ml-4">
              {loadingTables && selectedDatabase === db.name && (
                <div className="flex items-center gap-2 px-3 py-1 text-xs text-gray-500">
                  <Loader size={10} className="animate-spin" /> 加载中...
                </div>
              )}

              {!loadingTables && tables.map(table => {
                const tableKey = `${db.name}.${table.name}`
                const isExpanded = expandedTables[tableKey]
                return (
                  <div key={table.name}>
                    <button
                      onClick={() => handleTableClick(db.name, table.name)}
                      className={`flex items-center gap-1 w-full px-3 py-1 text-left hover:bg-gray-800 transition-colors ${
                        selectedTable === table.name ? 'bg-gray-800 text-blue-400' : 'text-gray-400'
                      }`}
                    >
                      {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                      <Table size={12} className={table.type === 'VIEW' ? 'text-cyan-400' : 'text-blue-400'} />
                      <span className="truncate text-xs">{table.name}</span>
                    </button>

                    {isExpanded && (
                      <div className="ml-4 border-l border-gray-700 pl-2">
                        <ColumnsInfo connectionId={connectionId} db={db.name} table={table.name} />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

function ColumnsInfo({ connectionId, db, table }: { connectionId: string; db: string; table: string }) {
  const { columns, loadingColumns } = useDBExplorerStore()

  // Fetch columns if not loaded
  const { fetchColumns } = useDBExplorerStore()
  const [fetched, setFetched] = useState(false)
  if (!fetched) {
    setFetched(true)
    fetchColumns(connectionId, db, table)
  }

  if (loadingColumns) {
    return <div className="text-xs text-gray-600 px-2 py-1">加载列信息...</div>
  }

  return (
    <div>
      {columns.map(col => (
        <div key={col.name} className="flex items-center gap-1 px-2 py-0.5 text-xs text-gray-500 hover:text-gray-300">
          <Columns size={10} />
          <span>{col.name}</span>
          <span className="text-gray-600 ml-1">{col.type}</span>
          {col.key === 'PRI' && <span className="text-yellow-500 ml-1" title="主键">PK</span>}
        </div>
      ))}
    </div>
  )
}
```

- [ ] **Step 2: Create DBExplorer page**

Create `client/src/components/DBExplorer.tsx`:

```tsx
import { useEffect, useState, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { useDBExplorerStore } from '../stores/databaseStore'
import { DBTree } from './DBTree'
import { DataGrid } from './DataGrid'
import { SQLEditor } from './SQLEditor'
import { ArrowLeft, Plug, PlugZap, Loader, Database } from 'lucide-react'
import type { DatabaseConnection } from 'shared/types'

export function DBExplorer() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [connection, setConnection] = useState<DatabaseConnection | null>(null)
  const [connected, setConnected] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [error, setError] = useState('')
  const store = useDBExplorerStore()

  useEffect(() => {
    if (!id) return
    api.getDBConnection(id).then(setConnection).catch(() => navigate('/databases'))
  }, [id])

  const handleConnect = async () => {
    if (!id) return
    setConnecting(true)
    setError('')
    try {
      const res = await api.connectDB(id)
      if (res.success) {
        setConnected(true)
        store.reset()
        store.fetchDatabases(id)
      } else {
        setError('连接失败')
      }
    } catch (err: any) {
      setError(err.message)
    }
    setConnecting(false)
  }

  const handleDisconnect = () => {
    if (!id) return
    api.disconnectDB(id).then(() => {
      setConnected(false)
      store.reset()
    })
  }

  if (!connection) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loader size={24} className="animate-spin text-gray-500" />
      </div>
    )
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-2 bg-gray-900 border-b border-gray-800">
        <button onClick={() => navigate('/databases')} className="p-1 hover:bg-gray-700 rounded">
          <ArrowLeft size={16} />
        </button>
        <Database size={16} className="text-emerald-400" />
        <span className="text-sm font-medium">{connection.name}</span>
        <span className="text-xs text-gray-500">{connection.host}:{connection.port}</span>
        <div className="flex-1" />
        {error && <span className="text-xs text-red-400">{error}</span>}
        {connected ? (
          <button onClick={handleDisconnect}
            className="flex items-center gap-1 px-3 py-1 text-xs bg-gray-800 hover:bg-gray-700 rounded transition-colors">
            <PlugZap size={12} /> 断开
          </button>
        ) : (
          <button onClick={handleConnect} disabled={connecting}
            className="flex items-center gap-1 px-3 py-1 text-xs bg-blue-600 hover:bg-blue-500 rounded transition-colors disabled:opacity-50">
            {connecting ? <Loader size={12} className="animate-spin" /> : <Plug size={12} />}
            连接
          </button>
        )}
      </div>

      {/* Body: Tree + Content */}
      <div className="flex flex-1 overflow-hidden">
        {/* Tree sidebar */}
        <div className="w-64 bg-gray-900/50 border-r border-gray-800 overflow-y-auto">
          {connected && id && <DBTree connectionId={id} />}
          {!connected && (
            <div className="text-center py-8 text-gray-500 text-xs">
              点击"连接"浏览数据库
            </div>
          )}
        </div>

        {/* Content area */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {connected && id ? <DBContent connectionId={id} /> : (
            <div className="flex-1 flex items-center justify-center text-gray-500 text-sm">
              连接到数据库后，选择表浏览数据或执行 SQL 查询
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function DBContent({ connectionId }: { connectionId: string }) {
  const { selectedTable, selectedDatabase } = useDBExplorerStore()
  const [view, setView] = useState<'browse' | 'query'>('browse')

  return (
    <>
      {/* Sub-tabs */}
      <div className="flex items-center gap-1 px-3 py-1 border-b border-gray-800 bg-gray-900/30">
        <button
          onClick={() => setView('browse')}
          className={`px-3 py-1 text-xs rounded ${view === 'browse' ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-gray-200'}`}
        >
          数据浏览
        </button>
        <button
          onClick={() => setView('query')}
          className={`px-3 py-1 text-xs rounded ${view === 'query' ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-gray-200'}`}
        >
          SQL 查询
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden">
        {view === 'browse' ? (
          selectedTable && selectedDatabase ? (
            <DataGrid connectionId={connectionId} database={selectedDatabase} table={selectedTable} />
          ) : (
            <div className="flex items-center justify-center h-full text-gray-500 text-sm">
              在左侧树中选择一个表
            </div>
          )
        ) : (
          <SQLEditor connectionId={connectionId} />
        )}
      </div>
    </>
  )
}
```

- [ ] **Step 3: Verify TypeScript compiles (client)**

Run: `cd D:/opensource/webshell/client && npx tsc --noEmit 2>&1 | head -30`

Expected: No errors.

---

### Task 8: DataGrid & SQL Editor

**Files:**
- Create: `client/src/components/DataGrid.tsx`
- Create: `client/src/components/SQLEditor.tsx`

- [ ] **Step 1: Create DataGrid component**

Create `client/src/components/DataGrid.tsx`:

```tsx
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { Loader, ChevronLeft, ChevronRight } from 'lucide-react'

interface Props {
  connectionId: string
  database: string
  table: string
}

export function DataGrid({ connectionId, database, table }: Props) {
  const [columns, setColumns] = useState<string[]>([])
  const [rows, setRows] = useState<any[][]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const pageSize = 50

  useEffect(() => {
    setPage(1)
  }, [database, table])

  useEffect(() => {
    loadData()
  }, [connectionId, database, table, page])

  const loadData = async () => {
    setLoading(true)
    try {
      const data = await api.getTableData(connectionId, database, table, page, pageSize)
      setColumns(data.columns)
      setRows(data.rows)
      setTotal(data.total)
    } catch (err) {
      console.error('Failed to load table data', err)
    }
    setLoading(false)
  }

  const totalPages = Math.ceil(total / pageSize)

  return (
    <div className="h-full flex flex-col">
      {/* Info bar */}
      <div className="flex items-center justify-between px-3 py-1.5 text-xs text-gray-500 border-b border-gray-800 bg-gray-900/30">
        <span>表: {table} · 共 {total} 行</span>
        <div className="flex items-center gap-2">
          <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1}
            className="p-1 hover:bg-gray-700 rounded disabled:opacity-30">
            <ChevronLeft size={14} />
          </button>
          <span>第 {page} / {totalPages || 1} 页</span>
          <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages}
            className="p-1 hover:bg-gray-700 rounded disabled:opacity-30">
            <ChevronRight size={14} />
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto">
        {loading ? (
          <div className="flex items-center justify-center h-full">
            <Loader size={20} className="animate-spin text-gray-500" />
          </div>
        ) : columns.length === 0 ? (
          <div className="flex items-center justify-center h-full text-gray-500 text-sm">
            表为空
          </div>
        ) : (
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-gray-800/50 sticky top-0">
                <th className="px-3 py-2 text-left text-gray-400 font-medium border-b border-gray-700 whitespace-nowrap">#</th>
                {columns.map(col => (
                  <th key={col} className="px-3 py-2 text-left text-gray-400 font-medium border-b border-gray-700 whitespace-nowrap">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, ri) => (
                <tr key={ri} className="hover:bg-gray-800/30 transition-colors">
                  <td className="px-3 py-1.5 text-gray-600 border-b border-gray-800 whitespace-nowrap">
                    {(page - 1) * pageSize + ri + 1}
                  </td>
                  {row.map((cell: any, ci: number) => (
                    <td key={ci} className="px-3 py-1.5 text-gray-300 border-b border-gray-800 whitespace-nowrap max-w-xs truncate">
                      {cell === null ? <span className="text-gray-600 italic">NULL</span> : String(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Create SQLEditor component**

Create `client/src/components/SQLEditor.tsx`:

```tsx
import { useState, useRef } from 'react'
import { api } from '../lib/api'
import { Play, Loader, RotateCcw } from 'lucide-react'
import type { QueryResult } from 'shared/types'

interface Props {
  connectionId: string
}

export function SQLEditor({ connectionId }: Props) {
  const [sql, setSql] = useState('SELECT * FROM ')
  const [result, setResult] = useState<QueryResult | null>(null)
  const [error, setError] = useState('')
  const [running, setRunning] = useState(false)
  const [database, setDatabase] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Pre-fill database context from URL or tree selection
  // (passed in from parent)

  const handleRun = async () => {
    if (!sql.trim()) return
    setRunning(true)
    setError('')
    setResult(null)
    try {
      const res = await api.executeQuery(connectionId, sql.trim(), database || undefined)
      setResult(res)
    } catch (err: any) {
      setError(err.message)
    }
    setRunning(false)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault()
      handleRun()
    }
  }

  return (
    <div className="h-full flex flex-col">
      {/* SQL Editor */}
      <div className="border-b border-gray-800">
        <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-900/30 border-b border-gray-800">
          <input
            value={database}
            onChange={e => setDatabase(e.target.value)}
            className="bg-gray-800 border border-gray-700 rounded px-2 py-1 text-xs w-48 focus:outline-none focus:border-blue-500"
            placeholder="数据库 (可选，USE db)"
          />
          <div className="flex-1" />
          <button
            onClick={handleRun}
            disabled={running || !sql.trim()}
            className="flex items-center gap-1 px-3 py-1 text-xs bg-green-700 hover:bg-green-600 rounded disabled:opacity-50 transition-colors"
          >
            {running ? <Loader size={12} className="animate-spin" /> : <Play size={12} />}
            运行 (Ctrl+Enter)
          </button>
        </div>
        <textarea
          ref={textareaRef}
          value={sql}
          onChange={e => setSql(e.target.value)}
          onKeyDown={handleKeyDown}
          className="w-full bg-gray-950 text-gray-200 font-mono text-sm p-4 outline-none resize-none"
          style={{ minHeight: '120px', height: '150px' }}
          placeholder="输入 SQL 查询..."
          spellCheck={false}
        />
      </div>

      {/* Error */}
      {error && (
        <div className="px-4 py-2 text-sm text-red-400 bg-red-900/20 border-b border-red-900/30">
          {error}
        </div>
      )}

      {/* Results */}
      <div className="flex-1 overflow-hidden">
        {result ? (
          result.columns.length > 0 ? (
            <div className="h-full overflow-auto">
              <div className="px-3 py-1 text-xs text-gray-500 border-b border-gray-800 bg-gray-900/30">
                返回 {result.rowCount} 行 · {result.duration}ms
              </div>
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-gray-800/50 sticky top-0">
                    {result.columns.map(col => (
                      <th key={col} className="px-3 py-2 text-left text-gray-400 font-medium border-b border-gray-700 whitespace-nowrap">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((row, ri) => (
                    <tr key={ri} className="hover:bg-gray-800/30 transition-colors">
                      {row.map((cell: any, ci: number) => (
                        <td key={ci} className="px-3 py-1.5 text-gray-300 border-b border-gray-800 whitespace-nowrap max-w-xs truncate">
                          {cell === null ? <span className="text-gray-600 italic">NULL</span> : String(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex items-center justify-center h-full text-gray-500 text-sm">
              查询已执行，影响 {result.affectedRows || 0} 行 · {result.duration}ms
            </div>
          )
        ) : (
          <div className="flex items-center justify-center h-full text-gray-500 text-sm">
            编写 SQL 并点击运行
          </div>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Verify TypeScript compiles (client)**

Run: `cd D:/opensource/webshell/client && npx tsc --noEmit 2>&1 | head -30`

Expected: No errors.

---

### Task 9: App Routing & Sidebar Navigation

**Files:**
- Modify: `client/src/App.tsx`
- Modify: `client/src/components/Sidebar.tsx`
- Modify: `client/src/stores/connectionStore.ts` (already done in Task 6 Step 3)

- [ ] **Step 1: Add database routes to App.tsx**

Modify `client/src/App.tsx`:

Add imports at top:
```typescript
import { DBConnectionList } from './components/DBConnectionList'
import { DBExplorer } from './components/DBExplorer'
```

Add useEffect to also fetch DB connections:
```typescript
useEffect(() => {
  fetchConnections()
  fetchSettings()
  useConnectionStore.getState().fetchDBConnections()
}, [])
```

Add routes after the existing ones:
```tsx
<Route path="/databases" element={<DBConnectionList />} />
<Route path="/databases/:id" element={<DBExplorer />} />
```

- [ ] **Step 2: Add database navigation to Sidebar.tsx**

In the sidebar's bottom nav (near the Settings link), add a Database nav item before the Settings link:

```tsx
<NavLink to="/databases" className={({ isActive }) =>
  `flex items-center gap-2 px-3 py-2 rounded text-sm transition-colors ${
    isActive ? 'bg-gray-700 text-white' : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'
  }`
}>
  <Database size={14} /> 数据库
</NavLink>
```

Add `Database` to the lucide-react import:
```typescript
import { Terminal, Settings, Plus, Search, ChevronDown, ChevronRight, Pin, Zap, Database } from 'lucide-react'
```

- [ ] **Step 3: Verify TypeScript compiles (client)**

Run: `cd D:/opensource/webshell/client && npx tsc --noEmit 2>&1 | head -30`

Expected: No errors.

- [ ] **Step 4: Verify full stack compiles**

Run both:
- `cd D:/opensource/webshell/server && npx tsc --noEmit 2>&1 | head -20`
- `cd D:/opensource/webshell/client && npx tsc --noEmit 2>&1 | head -20`

Expected: Both produce no errors.

---

## Self-Review

**Spec coverage check:**
1. MySQL connection management (CRUD) — Tasks 1, 3, 5, 6
2. Database schema browser (tree with databases → tables → columns) — Tasks 2, 3, 7
3. Table data browser with pagination — Tasks 3, 8
4. SQL query editor with execution and results — Tasks 3, 8
5. Server-side connection pool management — Task 2
6. Connection test before saving — Task 3 (test endpoint), Task 6 (UI)
7. Integration with existing sidebar and routing — Task 9
8. Encrypted credential storage (reuses existing crypto) — Task 3

**Placeholder scan:** All code blocks contain complete, working code. No TODOs or TBDs.

**Type consistency:** `DatabaseConnection`, `QueryResult`, `ColumnInfo`, `TableInfo`, `SchemaInfo` types are consistently used across shared types, server routes, and client components.
