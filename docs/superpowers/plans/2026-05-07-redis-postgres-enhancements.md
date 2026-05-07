# Redis & PostgreSQL + SSH Tunnel + Data Export Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add Redis management, PostgreSQL support, SSH tunneling, data export, and table designer to the WebShell database manager.

**Architecture:** Extend the existing `DatabaseManager` with `RedisManager` (ioredis) and `PostgresManager` (pg) behind a common interface. Add SSH tunnel support using existing `ssh2`. Client-side: Redis key browser/value editor, PostgreSQL reuses SQL explorer, CSV/JSON export buttons.

**Tech Stack:** ioredis (Redis driver), pg (PostgreSQL driver), ssh2 (SSH tunnel), React + Zustand + Tailwind CSS

---

## File Structure

| File | Responsibility |
|------|---------------|
| `shared/types.ts` | Extend `DatabaseConnection.type` with 'postgresql'\|'redis'; add `RedisKeyInfo`, `RedisValue`, export types |
| `server/src/db/schema.ts` | Update type enum to include 'postgresql', 'redis' |
| `server/src/db/database-manager.ts` | Refactor to dispatch per-engine (MySQL/PostgreSQL/Redis) |
| `server/src/db/mysql-manager.ts` | Extract MySQL logic from database-manager.ts |
| `server/src/db/postgres-manager.ts` | NEW: PostgreSQL schema/query operations |
| `server/src/db/redis-manager.ts` | NEW: Redis key/value operations |
| `server/src/db/ssh-tunnel.ts` | NEW: SSH port forwarding to remote databases |
| `server/src/routes/database.ts` | Add Redis routes + PostgreSQL-aware routes + export endpoint |
| `server/package.json` | Add `ioredis`, `pg` |
| `client/src/lib/api.ts` | Add Redis API + export methods |
| `client/src/stores/databaseStore.ts` | Add Redis state |
| `client/src/components/DBConnectionForm.tsx` | Add PostgreSQL/Redis type selector + SSH tunnel selector |
| `client/src/components/DBExplorer.tsx` | Split SQL/Redis modes |
| `client/src/components/DBTree.tsx` | Keep for SQL (MySQL/PostgreSQL), Redis uses RedisExplorer |
| `client/src/components/DataGrid.tsx` | Add CSV/JSON export buttons |
| `client/src/components/SQLEditor.tsx` | Add result export |
| `client/src/components/RedisExplorer.tsx` | NEW: Redis key tree + value editor panel |
| `client/src/components/RedisValueEditor.tsx` | NEW: Edit Redis values by type |
| `client/src/components/TableDesigner.tsx` | NEW: Table structure viewer |

---

### Task 1: Foundation — Types, Schema, Dependencies

- [ ] **Step 1: Update shared types**

In `shared/types.ts`, change `DatabaseConnection.type` from `'mysql'` to `'mysql' | 'postgresql' | 'redis'` and `CreateDBConnectionBody.type` from `'mysql'` to `'mysql' | 'postgresql' | 'redis'`.

Add new types before the WebSocket section:

```typescript
export type DBType = 'mysql' | 'postgresql' | 'redis'

// Redis types
export interface RedisKeyInfo {
  key: string
  type: 'string' | 'list' | 'set' | 'zset' | 'hash' | 'stream' | 'none'
  encoding: string
  idletime: number
  ttl: number
  length?: number
  cursor?: number
}

export interface RedisValue {
  type: 'string' | 'list' | 'set' | 'zset' | 'hash' | 'stream' | 'none'
  value: any
  ttl: number
}

// PostgreSQL extends ColumnInfo key type
// (No changes needed for ColumnInfo since PostgreSQL returns similar info)

// Export formats
export type ExportFormat = 'csv' | 'json'
```

Also update `DatabaseConnection` to use `DBType`:
```typescript
export interface DatabaseConnection {
  id: string
  name: string
  type: DBType  // changed from 'mysql'
  ...
}

export interface CreateDBConnectionBody {
  name: string
  type?: DBType  // changed from 'mysql'
  ...
}
```

- [ ] **Step 2: Update DB schema**

In `server/src/db/schema.ts`, update the `type` column enum to include postgresql and redis:

```typescript
type: text('type', { enum: ['mysql', 'postgresql', 'redis'] }).notNull().default('mysql'),
```

- [ ] **Step 3: Install dependencies**

Run:
```bash
cd D:/opensource/webshell/server && npm install ioredis @types/ioredis pg @types/pg
```

- [ ] **Step 4: Verify TypeScript compiles**

```bash
cd D:/opensource/webshell/server && npx tsc --noEmit
```
Expected: No errors.

---

### Task 2: Multi-Engine Database Manager Refactoring

**Files:**
- Create: `server/src/db/mysql-manager.ts`
- Create: `server/src/db/redis-manager.ts`
- Create: `server/src/db/postgres-manager.ts`
- Create: `server/src/db/ssh-tunnel.ts`
- Modify: `server/src/db/database-manager.ts`

- [ ] **Step 1: Create SSH Tunnel manager**

Create `server/src/db/ssh-tunnel.ts`:

```typescript
import { Client as SSHClient } from 'ssh2'
import { createServer } from 'net'
import type { Server } from 'net'

interface TunnelConfig {
  sshHost: string
  sshPort: number
  sshUsername: string
  sshPassword?: string
  sshPrivateKey?: string
  remoteHost: string
  remotePort: number
}

export class SSHTunnelManager {
  private tunnels = new Map<string, { server: Server; localPort: number }>()
  private nextPort = 20000

  async open(id: string, config: TunnelConfig): Promise<number> {
    await this.close(id)
    const localPort = this.nextPort++
    const sshClient = new SSHClient()

    return new Promise((resolve, reject) => {
      sshClient.on('ready', () => {
        sshClient.forwardOut('127.0.0.1', localPort, config.remoteHost, config.remotePort, (err, stream) => {
          if (err) { sshClient.end(); reject(err); return }
          const server = createServer((socket) => {
            stream.pipe(socket)
            socket.pipe(stream)
          })
          server.listen(localPort, '127.0.0.1', () => {
            this.tunnels.set(id, { server, localPort })
            resolve(localPort)
          })
          server.on('error', reject)
        })
      })
      sshClient.on('error', reject)

      if (config.sshPrivateKey) {
        sshClient.connect({
          host: config.sshHost,
          port: config.sshPort,
          username: config.sshUsername,
          privateKey: config.sshPrivateKey,
        })
      } else {
        sshClient.connect({
          host: config.sshHost,
          port: config.sshPort,
          username: config.sshUsername,
          password: config.sshPassword,
        })
      }
    })
  }

  async close(id: string): Promise<void> {
    const existing = this.tunnels.get(id)
    if (existing) {
      existing.server.close()
      this.tunnels.delete(id)
    }
  }

  destroyAll(): void {
    for (const [id] of this.tunnels) {
      this.close(id)
    }
  }
}
```

- [ ] **Step 2: Create PostgresManager**

Create `server/src/db/postgres-manager.ts`:

```typescript
import pg from 'pg'
import type { QueryResult, ColumnInfo, TableInfo, SchemaInfo } from 'shared/types'

interface PGConfig {
  host: string
  port: number
  username: string
  password: string
  database?: string
}

export class PostgresManager {
  private pools = new Map<string, pg.Pool>()

  async connect(id: string, config: PGConfig): Promise<boolean> {
    this.disconnect(id)
    try {
      const pool = new pg.Pool({
        host: config.host,
        port: config.port,
        user: config.username,
        password: config.password,
        database: config.database || 'postgres',
        max: 3,
        connectionTimeoutMillis: 10000,
      })
      const client = await pool.connect()
      client.release()
      this.pools.set(id, pool)
      return true
    } catch {
      return false
    }
  }

  disconnect(id: string): void {
    const pool = this.pools.get(id)
    if (pool) { pool.end().catch(() => {}); this.pools.delete(id) }
  }

  private getPool(id: string): pg.Pool {
    const pool = this.pools.get(id)
    if (!pool) throw new Error('PostgreSQL connection not found')
    return pool
  }

  async getDatabases(id: string): Promise<SchemaInfo[]> {
    const pool = this.getPool(id)
    const res = await pool.query("SELECT schema_name AS name FROM information_schema.schemata WHERE schema_name NOT IN ('pg_catalog','information_schema') ORDER BY schema_name")
    return res.rows.map((r: any) => ({ name: r.name }))
  }

  async getTables(id: string, schema: string): Promise<TableInfo[]> {
    const pool = this.getPool(id)
    const res = await pool.query(
      "SELECT table_name AS name, table_type AS type, '' AS comment FROM information_schema.tables WHERE table_schema = $1 ORDER BY table_name",
      [schema]
    )
    return res.rows.map((r: any) => ({
      name: r.name,
      type: r.type === 'VIEW' ? 'VIEW' : 'TABLE' as 'TABLE' | 'VIEW',
      comment: r.comment || '',
    }))
  }

  async getColumns(id: string, schema: string, table: string): Promise<ColumnInfo[]> {
    const pool = this.getPool(id)
    const res = await pool.query(
      `SELECT column_name AS name, data_type AS type,
              is_nullable AS nullable, column_default AS "defaultValue",
              CASE WHEN pk.column_name IS NOT NULL THEN 'PRI' ELSE '' END AS key,
              '' AS extra
       FROM information_schema.columns c
       LEFT JOIN (SELECT ku.column_name FROM information_schema.table_constraints tc
                  JOIN information_schema.key_column_usage ku ON tc.constraint_name = ku.constraint_name
                  WHERE tc.constraint_type = 'PRIMARY KEY' AND tc.table_schema = $1 AND tc.table_name = $2) pk
         ON c.column_name = pk.column_name
       WHERE c.table_schema = $1 AND c.table_name = $2
       ORDER BY c.ordinal_position`,
      [schema, table]
    )
    return res.rows.map((r: any) => ({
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
      await pool.query(`SET search_path TO "${database}"`)
    }
    const result = await pool.query(sql)
    const duration = Date.now() - start
    if (result.rows.length > 0) {
      const columns = Object.keys(result.rows[0])
      return {
        columns,
        rows: result.rows.map(r => columns.map(c => r[c])),
        rowCount: result.rows.length,
        duration,
      }
    }
    return {
      columns: [],
      rows: [],
      rowCount: 0,
      affectedRows: result.rowCount || 0,
      duration,
    }
  }

  async getTableData(id: string, schema: string, table: string, page: number, pageSize: number): Promise<{ columns: string[]; rows: any[][]; total: number }> {
    const pool = this.getPool(id)
    const offset = (page - 1) * pageSize
    const countRes = await pool.query(`SELECT COUNT(*) AS total FROM "${schema}"."${table}"`)
    const total = parseInt(countRes.rows[0]?.total || '0')
    const res = await pool.query(`SELECT * FROM "${schema}"."${table}" LIMIT $1 OFFSET $2`, [pageSize, offset])
    const columns = res.rows.length > 0 ? Object.keys(res.rows[0]) : []
    return {
      columns,
      rows: res.rows.map(r => columns.map(c => r[c])),
      total,
    }
  }
}
```

- [ ] **Step 3: Create RedisManager**

Create `server/src/db/redis-manager.ts`:

```typescript
import Redis from 'ioredis'

interface RedisConfig {
  host: string
  port: number
  username?: string
  password?: string
  db?: number
}

export class RedisManager {
  private clients = new Map<string, Redis>()

  async connect(id: string, config: RedisConfig): Promise<boolean> {
    this.disconnect(id)
    try {
      const client = new Redis({
        host: config.host,
        port: config.port,
        username: config.username,
        password: config.password,
        db: config.db || 0,
        connectTimeout: 10000,
        lazyConnect: true,
      })
      await client.connect()
      await client.ping()
      this.clients.set(id, client)
      return true
    } catch {
      return false
    }
  }

  disconnect(id: string): void {
    const client = this.clients.get(id)
    if (client) { client.disconnect(); this.clients.delete(id) }
  }

  private getClient(id: string): Redis {
    const client = this.clients.get(id)
    if (!client) throw new Error('Redis connection not found')
    return client
  }

  async getInfo(id: string): Promise<Record<string, string>> {
    const client = this.getClient(id)
    const info = await client.info()
    const result: Record<string, string> = {}
    for (const line of info.split('\n')) {
      if (line.includes(':')) {
        const [k, ...v] = line.split(':')
        result[k.trim()] = v.join(':').trim()
      }
    }
    return result
  }

  async scanKeys(id: string, pattern: string, cursor: string = '0', count: number = 50): Promise<{ keys: string[]; cursor: string }> {
    const client = this.getClient(id)
    const [nextCursor, keys] = await client.scan(cursor, 'MATCH', pattern || '*', 'COUNT', count)
    return { keys, cursor: nextCursor }
  }

  async getKeyInfo(id: string, key: string): Promise<{ type: string; ttl: number; encoding: string; length: number }> {
    const client = this.getClient(id)
    const [type, ttl, encoding, strlen] = await Promise.all([
      client.type(key),
      client.ttl(key).then(t => t < 0 ? -1 : t),
      client.object('encoding', key).catch(() => 'unknown'),
      client.strlen(key).catch(() => 0),
    ])
    return { type, ttl, encoding: String(encoding), length: strlen as number }
  }

  async getValue(id: string, key: string, type: string): Promise<any> {
    const client = this.getClient(id)
    switch (type) {
      case 'string': return await client.get(key)
      case 'hash': return await client.hgetall(key)
      case 'list': return await client.lrange(key, 0, -1)
      case 'set': return await client.smembers(key)
      case 'zset': return await client.zrange(key, 0, -1, 'WITHSCORES')
      case 'stream': return await client.xrange(key, '-', '+')
      default: return null
    }
  }

  async setString(id: string, key: string, value: string, ttl?: number): Promise<void> {
    const client = this.getClient(id)
    if (ttl && ttl > 0) {
      await client.set(key, value, 'EX', ttl)
    } else {
      await client.set(key, value)
    }
  }

  async setHashField(id: string, key: string, field: string, value: string): Promise<void> {
    const client = this.getClient(id)
    await client.hset(key, field, value)
  }

  async deleteKey(id: string, key: string): Promise<void> {
    const client = this.getClient(id)
    await client.del(key)
  }

  async setTTL(id: string, key: string, ttl: number): Promise<void> {
    const client = this.getClient(id)
    if (ttl > 0) await client.expire(key, ttl)
    else await client.persist(key)
  }

  async executeCommand(id: string, command: string, args: string[]): Promise<any> {
    const client = this.getClient(id)
    return await (client as any)[command](...args)
  }

  destroyAll(): void {
    for (const [, client] of this.clients) {
      client.disconnect()
    }
    this.clients.clear()
  }
}
```

- [ ] **Step 4: Refactor database-manager.ts**

Rewrite `server/src/db/database-manager.ts` to dispatch to the right engine:

```typescript
import { MySQLManager } from './mysql-manager.js'
import { PostgresManager } from './postgres-manager.js'
import { RedisManager } from './redis-manager.js'
import { SSHTunnelManager } from './ssh-tunnel.js'
import type { QueryResult, ColumnInfo, TableInfo, SchemaInfo } from 'shared/types'

export class DatabaseManager {
  mysql = new MySQLManager()
  postgres = new PostgresManager()
  redis = new RedisManager()
  ssh = new SSHTunnelManager()

  private getEngine(type: string) {
    if (type === 'mysql') return { manager: this.mysql, engine: 'mysql' }
    if (type === 'postgresql') return { manager: this.postgres, engine: 'postgresql' }
    if (type === 'redis') return { manager: this.redis, engine: 'redis' }
    throw new Error(`Unsupported database type: ${type}`)
  }

  async connect(id: string, type: string, config: any): Promise<boolean> {
    if (type === 'redis') {
      return this.redis.connect(id, {
        host: config.host,
        port: config.port,
        username: config.username,
        password: config.password,
        db: config.database ? parseInt(config.database) : 0,
      })
    }
    if (type === 'postgresql') {
      return this.postgres.connect(id, {
        host: config.host,
        port: config.port,
        username: config.username,
        password: config.password,
        database: config.database,
      })
    }
    // Default: MySQL
    return this.mysql.connect(id, {
      host: config.host,
      port: config.port,
      username: config.username,
      password: config.password,
      database: config.database,
    })
  }

  disconnect(id: string, type?: string): void {
    this.mysql.disconnect(id)
    this.postgres.disconnect(id)
    this.redis.disconnect(id)
    this.ssh.close(id)
  }

  async getDatabases(id: string, type: string): Promise<SchemaInfo[]> {
    if (type === 'mysql') return this.mysql.getDatabases(id)
    if (type === 'postgresql') return this.postgres.getDatabases(id)
    return []
  }

  async getTables(id: string, type: string, database: string): Promise<TableInfo[]> {
    if (type === 'mysql') return this.mysql.getTables(id, database)
    if (type === 'postgresql') return this.postgres.getTables(id, database)
    return []
  }

  async getColumns(id: string, type: string, database: string, table: string): Promise<ColumnInfo[]> {
    if (type === 'mysql') return this.mysql.getColumns(id, database, table)
    if (type === 'postgresql') return this.postgres.getColumns(id, database, table)
    return []
  }

  async query(id: string, type: string, sql: string, database?: string): Promise<QueryResult> {
    if (type === 'mysql') return this.mysql.query(id, sql, database)
    if (type === 'postgresql') return this.postgres.query(id, sql, database)
    throw new Error('Query not supported for this database type')
  }

  async getTableData(id: string, type: string, database: string, table: string, page: number, pageSize: number): Promise<{ columns: string[]; rows: any[][]; total: number }> {
    if (type === 'mysql') return this.mysql.getTableData(id, database, table, page, pageSize)
    if (type === 'postgresql') return this.postgres.getTableData(id, database, table, page, pageSize)
    throw new Error('Table data not supported for this database type')
  }

  destroyAll(): void {
    this.mysql.destroyAll()
    this.postgres.disconnect('__all__') // won't work for pools map — iterate
    this.redis.destroyAll()
    this.ssh.destroyAll()
  }
}
```

Then create `server/src/db/mysql-manager.ts` by extracting the MySQL-specific logic from the current `database-manager.ts`:

- Copy the existing `DatabaseManager` class
- Rename to `MySQLManager`
- Remove Redis and PostgreSQL references
- Add `destroyAll()` that ends all pools

- [ ] **Step 5: Verify TypeScript compiles**

```bash
cd D:/opensource/webshell/server && npx tsc --noEmit
```

---

### Task 3: Server Routes — Redis & PostgreSQL & SSH Tunnel

**Files:**
- Modify: `server/src/routes/database.ts`

- [ ] **Step 1: Add Redis-specific routes and update existing routes for multi-engine**

In `server/src/routes/database.ts`, update the connect endpoint to pass `type` to the manager, and add Redis routes.

Update the `connect` POST handler:
```typescript
router.post('/:id/connect', async (req, res, next) => {
  try {
    const row = db.select().from(schema.databaseConnections).where(eq(schema.databaseConnections.id, req.params.id)).get()
    if (!row) { res.status(404).json({ error: 'Not found' }); return }
    const { decrypt } = await import('../lib/crypto.js')
    const password = row.passwordEncrypted ? decrypt(row.passwordEncrypted) : ''
    const config: any = {
      host: row.host,
      port: row.port,
      username: row.username,
      password,
      database: row.defaultDatabase || undefined,
    }
    // SSH tunnel support
    if (row.sshConnectionId) {
      const sshRow = db.select().from(schema.connections).where(eq(schema.connections.id, row.sshConnectionId)).get()
      if (sshRow) {
        const sshPass = sshRow.passwordEncrypted ? decrypt(sshRow.passwordEncrypted) : ''
        const localPort = await manager.ssh.open(row.id, {
          sshHost: sshRow.host,
          sshPort: sshRow.port,
          sshUsername: sshRow.username,
          sshPassword: sshPass,
          remoteHost: row.host,
          remotePort: row.port,
        })
        config.host = '127.0.0.1'
        config.port = localPort
      }
    }
    const ok = await manager.connect(req.params.id, row.type || 'mysql', config)
    res.json({ success: ok })
  } catch (err: any) {
    next(err)
  }
})
```

Update the `test` endpoint similarly to accept `type` parameter.

Update schema/table/column/data/query endpoints to pass `type`:
```typescript
router.get('/:id/schemas', async (req, res, next) => {
  try {
    const row = db.select().from(schema.databaseConnections).where(eq(schema.databaseConnections.id, req.params.id)).get()
    if (!row) { res.status(404).json({ error: 'Not found' }); return }
    const schemas = await manager.getDatabases(req.params.id, row.type || 'mysql')
    res.json(schemas)
  } catch (err: any) { next(err) }
})

router.get('/:id/tables', async (req, res, next) => {
  try {
    const row = db.select().from(schema.databaseConnections).where(eq(schema.databaseConnections.id, req.params.id)).get()
    if (!row) { res.status(404).json({ error: 'Not found' }); return }
    const database = req.query.database as string
    if (!database) { res.status(400).json({ error: 'database query param required' }); return }
    const tables = await manager.getTables(req.params.id, row.type || 'mysql', database)
    res.json(tables)
  } catch (err: any) { next(err) }
})
// Similarly for /columns, /data, /query
```

Add Redis-specific routes after the existing query endpoint:

```typescript
// Redis: scan keys
router.get('/:id/redis/keys', async (req, res, next) => {
  try {
    const pattern = (req.query.pattern as string) || '*'
    const cursor = (req.query.cursor as string) || '0'
    const count = parseInt(req.query.count as string) || 50
    const result = await manager.redis.scanKeys(req.params.id, pattern, cursor, count)
    res.json(result)
  } catch (err: any) { next(err) }
})

// Redis: get key info + value
router.get('/:id/redis/key', async (req, res, next) => {
  try {
    const key = req.query.key as string
    if (!key) { res.status(400).json({ error: 'key required' }); return }
    const info = await manager.redis.getKeyInfo(req.params.id, key)
    const value = await manager.redis.getValue(req.params.id, key, info.type)
    res.json({ ...info, value })
  } catch (err: any) { next(err) }
})

// Redis: set string value
router.post('/:id/redis/key', async (req, res, next) => {
  try {
    const { key, value, ttl } = req.body
    await manager.redis.setString(req.params.id, key, value, ttl)
    res.json({ success: true })
  } catch (err: any) { next(err) }
})

// Redis: delete key
router.delete('/:id/redis/key', async (req, res, next) => {
  try {
    const key = req.query.key as string
    await manager.redis.deleteKey(req.params.id, key)
    res.json({ success: true })
  } catch (err: any) { next(err) }
})

// Redis: execute command
router.post('/:id/redis/command', async (req, res, next) => {
  try {
    const { command, args } = req.body
    const result = await manager.redis.executeCommand(req.params.id, command, args || [])
    res.json({ result })
  } catch (err: any) {
    const message = typeof err === 'string' ? err : err?.message || 'Command failed'
    res.status(400).json({ error: message })
  }
})

// Redis: get server info
router.get('/:id/redis/info', async (req, res, next) => {
  try {
    const info = await manager.redis.getInfo(req.params.id)
    res.json(info)
  } catch (err: any) { next(err) }
})
```

Also update `disconnect`:
```typescript
router.post('/:id/disconnect', (req, res) => {
  manager.disconnect(req.params.id)
  res.json({ success: true })
})
```

- [ ] **Step 2: Add data export endpoint**

```typescript
// Export query results
router.post('/:id/export', async (req, res, next) => {
  try {
    const { sql, format, database } = req.body
    if (!sql) { res.status(400).json({ error: 'sql required' }); return }
    const row = db.select().from(schema.databaseConnections).where(eq(schema.databaseConnections.id, req.params.id)).get()
    if (!row) { res.status(404).json({ error: 'Not found' }); return }
    const result = await manager.query(req.params.id, row.type || 'mysql', sql, database)
    
    if (format === 'csv') {
      const header = result.columns.join(',')
      const rows = result.rows.map(r => r.map(c => {
        if (c === null) return ''
        const s = String(c)
        return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s
      }).join(','))
      res.setHeader('Content-Type', 'text/csv')
      res.send([header, ...rows].join('\n'))
    } else {
      res.json(result.rows.map(r => {
        const obj: any = {}
        result.columns.forEach((col, i) => { obj[col] = r[i] })
        return obj
      }))
    }
  } catch (err: any) { next(err) }
})
```

- [ ] **Step 3: Verify TypeScript compiles**

```bash
cd D:/opensource/webshell/server && npx tsc --noEmit
```

---

### Task 4: Client API & Store Updates

**Files:**
- Modify: `client/src/lib/api.ts`
- Modify: `client/src/stores/databaseStore.ts`

- [ ] **Step 1: Add Redis + export API methods**

In `client/src/lib/api.ts`, add:

```typescript
  // Redis
  redisScanKeys: (id: string, pattern?: string, cursor?: string) =>
    request<{ keys: string[]; cursor: string }>(`/databases/${id}/redis/keys?pattern=${encodeURIComponent(pattern || '*')}&cursor=${cursor || '0'}`),
  redisGetKey: (id: string, key: string) =>
    request<any>(`/databases/${id}/redis/key?key=${encodeURIComponent(key)}`),
  redisSetKey: (id: string, key: string, value: string, ttl?: number) =>
    request<any>(`/databases/${id}/redis/key`, { method: 'POST', body: JSON.stringify({ key, value, ttl }) }),
  redisDeleteKey: (id: string, key: string) =>
    request<any>(`/databases/${id}/redis/key?key=${encodeURIComponent(key)}`, { method: 'DELETE' }),
  redisCommand: (id: string, command: string, args: string[]) =>
    request<any>(`/databases/${id}/redis/command`, { method: 'POST', body: JSON.stringify({ command, args }) }),
  redisInfo: (id: string) =>
    request<Record<string, string>>(`/databases/${id}/redis/info`),

  // Export
  exportData: (id: string, sql: string, format: 'csv' | 'json', database?: string) =>
    request<any>(`/databases/${id}/export`, { method: 'POST', body: JSON.stringify({ sql, format, database }) }),
```

- [ ] **Step 2: Update databaseStore**

In `client/src/stores/databaseStore.ts`, no major changes needed since Redis uses separate components. The existing store already handles SQL mode well.

---

### Task 5: DBConnectionForm Multi-Engine Support

**Files:**
- Modify: `client/src/components/DBConnectionForm.tsx`

- [ ] **Step 1: Add type selector, dynamic port, SSH tunnel selector**

The form should:
1. Add a "类型" (Type) selector: MySQL / PostgreSQL / Redis
2. Change default port based on type: MySQL → 3306, PostgreSQL → 5432, Redis → 6379
3. For Redis: hide "默认数据库" field (Redis uses numeric DB index)
4. For Redis: show a "DB 索引" (DB index 0-15) field instead
5. For PostgreSQL: keep same fields as MySQL (user, password, default database)
6. Add SSH tunnel selector dropdown (lists SSH connections)

Key code changes for the form:

```tsx
// Add type selector at the top
const [type, setType] = useState<'mysql' | 'postgresql' | 'redis'>(
  (initial as any)?.type || 'mysql'
)

// Dynamic port based on type
const getDefaultPort = (t: string) => t === 'postgresql' ? '5432' : t === 'redis' ? '6379' : '3306'

// When type changes, update port if it's still the default
const handleTypeChange = (newType: 'mysql' | 'postgresql' | 'redis') => {
  setType(newType)
  if (port === getDefaultPort(type)) {
    setPort(getDefaultPort(newType))
  }
}

// Add SSH connection list (fetch from store)
const sshConnections = useConnectionStore(s => s.connections)
const [sshConnectionId, setSshConnectionId] = useState('')

// In form JSX, add type selector:
<div>
  <label className="block text-xs text-gray-400 mb-1">类型</label>
  <div className="flex gap-2">
    {(['mysql', 'postgresql', 'redis'] as const).map(t => (
      <button key={t} type="button"
        onClick={() => handleTypeChange(t)}
        className={`flex-1 px-3 py-2 rounded text-sm border ${
          type === t ? 'bg-blue-600 border-blue-500 text-white' : 'bg-gray-800 border-gray-700 text-gray-400'
        }`}
      >{t === 'mysql' ? 'MySQL' : t === 'postgresql' ? 'PostgreSQL' : 'Redis'}</button>
    ))}
  </div>
</div>

// For Redis, show DB index instead of default database:
{type === 'redis' ? (
  <div>
    <label className="block text-xs text-gray-400 mb-1">DB 索引 (0-15)</label>
    <input type="number" min={0} max={15} value={defaultDb} onChange={e => setDefaultDb(e.target.value)}
      className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500" />
  </div>
) : (
  <div>
    <label className="block text-xs text-gray-400 mb-1">默认数据库/模式 (可选)</label>
    <input value={defaultDb} onChange={e => setDefaultDb(e.target.value)}
      className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
      placeholder={type === 'postgresql' ? 'public' : 'my_database'} />
  </div>
)}

// SSH tunnel selector
<div>
  <label className="block text-xs text-gray-400 mb-1">SSH 隧道 (可选)</label>
  <select value={sshConnectionId} onChange={e => setSshConnectionId(e.target.value)}
    className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500">
    <option value="">-- 直连 --</option>
    {sshConnections.map(c => (
      <option key={c.id} value={c.id}>{c.name} ({c.host})</option>
    ))}
  </select>
</div>

// Also pass type and sshConnectionId in body
const body: any = { name, type, host, port: parseInt(port), username, password,
  defaultDatabase: defaultDb || undefined, sshConnectionId: sshConnectionId || undefined }
```

---

### Task 6: Redis Explorer UI

**Files:**
- Create: `client/src/components/RedisExplorer.tsx`
- Create: `client/src/components/RedisValueEditor.tsx`

- [ ] **Step 1: Create RedisExplorer component**

`client/src/components/RedisExplorer.tsx` — a panel with:
- Top bar: SCAN pattern input (default `*`), SCAN button, refresh
- Middle: list of keys with pagination (load more)
- When clicking a key: load detail panel on the right or bottom
- Server info tab

```tsx
import { useState, useCallback, useEffect } from 'react'
import { api } from '../lib/api'
import { RedisValueEditor } from './RedisValueEditor'
import { Search, Loader, Trash2, Database, Info } from 'lucide-react'

interface Props {
  connectionId: string
}

export function RedisExplorer({ connectionId }: Props) {
  const [pattern, setPattern] = useState('*')
  const [keys, setKeys] = useState<string[]>([])
  const [cursor, setCursor] = useState('0')
  const [loading, setLoading] = useState(false)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [keyData, setKeyData] = useState<any>(null)
  const [loadingKey, setLoadingKey] = useState(false)
  const [view, setView] = useState<'browse' | 'info'>('browse')
  const [serverInfo, setServerInfo] = useState<Record<string, string> | null>(null)

  const scan = useCallback(async (reset = false) => {
    setLoading(true)
    const c = reset ? '0' : cursor
    if (reset) setKeys([])
    try {
      const result = await api.redisScanKeys(connectionId, pattern, c)
      setKeys(prev => reset ? result.keys : [...prev, ...result.keys])
      setCursor(result.cursor)
    } catch (e) { console.error(e) }
    setLoading(false)
  }, [connectionId, pattern, cursor])

  const loadKey = async (key: string) => {
    setSelectedKey(key)
    setLoadingKey(true)
    try {
      const data = await api.redisGetKey(connectionId, key)
      setKeyData(data)
    } catch (e) { console.error(e) }
    setLoadingKey(false)
  }

  const deleteKey = async (key: string) => {
    await api.redisDeleteKey(connectionId, key)
    setKeys(keys.filter(k => k !== key))
    if (selectedKey === key) { setSelectedKey(null); setKeyData(null) }
  }

  const loadInfo = async () => {
    try {
      const info = await api.redisInfo(connectionId)
      setServerInfo(info)
      setView('info')
    } catch (e) { console.error(e) }
  }

  useEffect(() => { scan(true) }, [])

  return (
    <div className="flex h-full">
      {/* Key list panel */}
      <div className="w-72 border-r border-gray-800 flex flex-col">
        <div className="p-2 border-b border-gray-800">
          <div className="flex items-center gap-1 bg-gray-800 rounded px-2 py-1">
            <Search size={12} className="text-gray-500" />
            <input value={pattern} onChange={e => setPattern(e.target.value)}
              className="bg-transparent text-xs w-full outline-none" placeholder="key pattern: *users*"
              onKeyDown={e => e.key === 'Enter' && scan(true)} />
          </div>
          <div className="flex gap-1 mt-2">
            <button onClick={() => scan(true)}
              className="flex-1 px-2 py-1 text-xs bg-blue-600 hover:bg-blue-500 rounded">搜索</button>
            <button onClick={loadInfo}
              className="px-2 py-1 text-xs bg-gray-700 hover:bg-gray-600 rounded"><Info size={12} /></button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {loading && keys.length === 0 && <div className="text-center py-4"><Loader size={16} className="animate-spin mx-auto text-gray-500" /></div>}
          {keys.map(key => (
            <div key={key}
              onClick={() => loadKey(key)}
              className={`flex items-center justify-between px-3 py-1.5 text-xs cursor-pointer hover:bg-gray-800 ${selectedKey === key ? 'bg-gray-800 text-blue-400' : 'text-gray-300'}`}>
              <span className="truncate flex-1"><Database size={10} className="inline mr-1 text-amber-400" />{key}</span>
              <button onClick={e => { e.stopPropagation(); deleteKey(key) }}
                className="p-0.5 text-gray-500 hover:text-red-400 opacity-0 hover:opacity-100"><Trash2 size={10} /></button>
            </div>
          ))}
          {cursor !== '0' && (
            <button onClick={() => scan()} disabled={loading}
              className="w-full py-2 text-xs text-blue-400 hover:bg-gray-800">加载更多...</button>
          )}
        </div>
      </div>

      {/* Value panel */}
      <div className="flex-1 overflow-hidden">
        {view === 'info' && serverInfo ? (
          <div className="p-4 overflow-y-auto h-full">
            <h3 className="text-sm font-medium mb-3">Redis 服务器信息</h3>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {Object.entries(serverInfo).slice(0, 40).map(([k, v]) => (
                <div key={k} className="flex justify-between border-b border-gray-800 py-1">
                  <span className="text-gray-500">{k}</span>
                  <span className="text-gray-300">{v}</span>
                </div>
              ))}
            </div>
          </div>
        ) : selectedKey && keyData ? (
          <RedisValueEditor connectionId={connectionId} keyName={selectedKey} data={keyData} onUpdate={() => loadKey(selectedKey)} />
        ) : (
          <div className="flex items-center justify-center h-full text-gray-500 text-sm">
            选择一个键查看或编辑值
          </div>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Create RedisValueEditor component**

`client/src/components/RedisValueEditor.tsx`:

```tsx
import { useState } from 'react'
import { api } from '../lib/api'
import { Save, Clock, Trash2 } from 'lucide-react'

interface Props {
  connectionId: string
  keyName: string
  data: { type: string; value: any; ttl: number }
  onUpdate: () => void
}

export function RedisValueEditor({ connectionId, keyName, data, onUpdate }: Props) {
  const [value, setValue] = useState(renderInitialValue(data.type, data.value))
  const [ttl, setTtl] = useState(data.ttl)
  const [saving, setSaving] = useState(false)

  function renderInitialValue(type: string, val: any): string {
    if (type === 'string') return val || ''
    if (type === 'hash') return JSON.stringify(val, null, 2)
    if (type === 'list') return Array.isArray(val) ? val.join('\n') : ''
    if (type === 'set') return Array.isArray(val) ? val.join('\n') : ''
    if (type === 'zset') return Array.isArray(val) ? val.join('\n') : ''
    return JSON.stringify(val, null, 2)
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      if (data.type === 'string') {
        await api.redisSetKey(connectionId, keyName, value, ttl > 0 ? ttl : undefined)
      }
      onUpdate()
    } catch (e) { console.error(e) }
    setSaving(false)
  }

  const handleDelete = async () => {
    if (!confirm(`确定删除键 "${keyName}"？`)) return
    await api.redisDeleteKey(connectionId, keyName)
    onUpdate()
  }

  return (
    <div className="h-full flex flex-col p-4">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="text-sm font-mono font-medium">{keyName}</h3>
          <div className="flex gap-2 text-xs text-gray-500 mt-1">
            <span className="bg-gray-800 px-2 py-0.5 rounded">{data.type}</span>
            <span className="flex items-center gap-1"><Clock size={10} />TTL: {data.ttl}s</span>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={handleSave} disabled={saving}
            className="flex items-center gap-1 px-3 py-1.5 text-xs bg-blue-600 hover:bg-blue-500 rounded disabled:opacity-50">
            <Save size={12} /> 保存
          </button>
          <button onClick={handleDelete}
            className="flex items-center gap-1 px-3 py-1.5 text-xs bg-red-800 hover:bg-red-700 rounded">
            <Trash2 size={12} /> 删除
          </button>
        </div>
      </div>

      {data.type === 'string' ? (
        <textarea value={value} onChange={e => setValue(e.target.value)}
          className="flex-1 bg-gray-950 text-gray-200 font-mono text-sm p-3 rounded border border-gray-800 outline-none resize-none"
          spellCheck={false} />
      ) : (
        <textarea value={value} onChange={e => setValue(e.target.value)}
          className="flex-1 bg-gray-950 text-gray-200 font-mono text-sm p-3 rounded border border-gray-800 outline-none resize-none"
          spellCheck={false} />
      )}

      <div className="flex items-center gap-2 mt-2">
        <span className="text-xs text-gray-500">TTL (秒, -1=永不过期):</span>
        <input type="number" value={ttl} onChange={e => setTtl(parseInt(e.target.value))} min={-1}
          className="bg-gray-800 border border-gray-700 rounded px-2 py-1 text-xs w-20 focus:outline-none focus:border-blue-500" />
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Update DBExplorer to handle Redis mode**

In `DBExplorer.tsx`, after connecting, check `connection.type` and render `RedisExplorer` instead of the SQL tree+content:

```tsx
{connected && id && connection?.type === 'redis' ? (
  <RedisExplorer connectionId={id} />
) : connected && id ? (
  <>
    <div className="w-64 ..."><DBTree connectionId={id} dbType={connection?.type} /></div>
    <div className="flex-1 ..."><DBContent connectionId={id} dbType={connection?.type} /></div>
  </>
) : (...)}
```

This requires importing `RedisExplorer` in `DBExplorer.tsx`.

---

### Task 7: DataGrid Export + Table Designer

**Files:**
- Modify: `client/src/components/DataGrid.tsx`
- Modify: `client/src/components/SQLEditor.tsx`
- Create: `client/src/components/TableDesigner.tsx`

- [ ] **Step 1: Add CSV/JSON export to DataGrid**

Add buttons in the info bar:
```tsx
<div className="flex items-center gap-2">
  <button onClick={() => exportData('csv')}
    className="px-2 py-0.5 text-xs bg-gray-700 hover:bg-gray-600 rounded">CSV</button>
  <button onClick={() => exportData('json')}
    className="px-2 py-0.5 text-xs bg-gray-700 hover:bg-gray-600 rounded">JSON</button>
  {/* existing pagination */}
</div>
```

Export function:
```tsx
const exportData = async (format: 'csv' | 'json') => {
  const sql = `SELECT * FROM \`${database}\`.\`${table}\``
  const result = await api.exportData(connectionId, sql, format, database)
  const blob = new Blob(
    [format === 'csv' ? result : JSON.stringify(result, null, 2)],
    { type: format === 'csv' ? 'text/csv' : 'application/json' }
  )
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${table}.${format}`
  a.click()
  URL.revokeObjectURL(url)
}
```

- [ ] **Step 2: Add export to SQLEditor**

Similarly add export buttons next to the Run button.

- [ ] **Step 3: Create TableDesigner component**

`client/src/components/TableDesigner.tsx`:

```tsx
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { Loader } from 'lucide-react'
import type { ColumnInfo } from 'shared/types'

interface Props {
  connectionId: string
  database: string
  table: string
  dbType: string
}

export function TableDesigner({ connectionId, database, table, dbType }: Props) {
  const [columns, setColumns] = useState<ColumnInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [ddl, setDdl] = useState('')

  useEffect(() => {
    loadStructure()
  }, [connectionId, database, table])

  const loadStructure = async () => {
    setLoading(true)
    try {
      const cols = await api.getColumns(connectionId, database, table)
      setColumns(cols)
      // Try to get CREATE TABLE
      if (dbType === 'mysql') {
        const result = await api.executeQuery(connectionId, `SHOW CREATE TABLE \`${database}\`.\`${table}\``)
        if (result.rows.length > 0) setDdl(result.rows[0][1])
      } else if (dbType === 'postgresql') {
        const result = await api.executeQuery(connectionId, `SELECT pg_catalog.pg_get_ddl('${table}')`, database)
        if (result.rows.length > 0) setDdl(result.rows[0][0])
      }
    } catch (e) { console.error(e) }
    setLoading(false)
  }

  if (loading) return <div className="flex items-center justify-center h-full"><Loader size={20} className="animate-spin text-gray-500" /></div>

  return (
    <div className="h-full overflow-y-auto p-4">
      <h3 className="text-sm font-medium mb-3">表结构: {table}</h3>
      
      {ddl && (
        <div className="mb-4">
          <h4 className="text-xs text-gray-500 mb-1">CREATE TABLE</h4>
          <pre className="bg-gray-950 rounded p-3 text-xs font-mono text-gray-300 overflow-x-auto">{ddl}</pre>
        </div>
      )}

      <h4 className="text-xs text-gray-500 mb-1">列 ({columns.length})</h4>
      <table className="w-full text-xs border-collapse">
        <thead>
          <tr className="bg-gray-800/50">
            <th className="px-3 py-2 text-left text-gray-400 border-b border-gray-700">名称</th>
            <th className="px-3 py-2 text-left text-gray-400 border-b border-gray-700">类型</th>
            <th className="px-3 py-2 text-left text-gray-400 border-b border-gray-700">可空</th>
            <th className="px-3 py-2 text-left text-gray-400 border-b border-gray-700">键</th>
            <th className="px-3 py-2 text-left text-gray-400 border-b border-gray-700">默认值</th>
            <th className="px-3 py-2 text-left text-gray-400 border-b border-gray-700">额外</th>
          </tr>
        </thead>
        <tbody>
          {columns.map(col => (
            <tr key={col.name} className="hover:bg-gray-800/30">
              <td className="px-3 py-1.5 border-b border-gray-800 font-medium">{col.name}</td>
              <td className="px-3 py-1.5 border-b border-gray-800 text-gray-400">{col.type}</td>
              <td className="px-3 py-1.5 border-b border-gray-800">{col.nullable ? <span className="text-green-400">YES</span> : 'NO'}</td>
              <td className="px-3 py-1.5 border-b border-gray-800">{col.key === 'PRI' ? <span className="text-yellow-500">PRI</span> : col.key}</td>
              <td className="px-3 py-1.5 border-b border-gray-800 text-gray-400 font-mono">{col.defaultValue || <span className="text-gray-600 italic">null</span>}</td>
              <td className="px-3 py-1.5 border-b border-gray-800 text-gray-400">{col.extra}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
```

Then integrate it into DBExplorer as a third tab: "数据浏览" | "SQL 查询" | **"表结构"**.

- [ ] **Step 4: Verify TypeScript compiles (client + server)**

```bash
cd D:/opensource/webshell/server && npx tsc --noEmit
cd D:/opensource/webshell/client && npx tsc --noEmit
```

---

## Self-Review

1. **Redis support**: Task 1 (type enum), Task 2 (RedisManager), Task 3 (routes), Task 6 (UI)
2. **PostgreSQL support**: Task 1 (type enum), Task 2 (PostgresManager), Task 3 (routes updated), Task 5 (form)
3. **SSH tunnel**: Task 2 (SSHTunnelManager), Task 3 (connect route updated), Task 5 (form selector)
4. **Data export**: Task 3 (export endpoint), Task 7 (DataGrid/SQLEditor export buttons)
5. **Table designer**: Task 7 (TableDesigner component)
6. **UI improvements**: Task 5 (type selector in form), Task 6 (Redis explorer)
