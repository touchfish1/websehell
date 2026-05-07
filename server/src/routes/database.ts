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
      defaultDatabase: body.defaultDatabase !== undefined ? body.defaultDatabase : existing.defaultDatabase,
      sshConnectionId: body.sshConnectionId !== undefined ? body.sshConnectionId : existing.sshConnectionId,
      groupName: body.groupName || existing.groupName,
      sortOrder: body.sortOrder !== undefined ? body.sortOrder : existing.sortOrder,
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
      let config: any, dbType = 'mysql'
      if (req.params.id === '_new') {
        const body = req.body
        dbType = body.type || 'mysql'
        config = { host: body.host, port: body.port || 3306, username: body.username, password: body.password || '' }
      } else {
        const row = db.select().from(schema.databaseConnections).where(eq(schema.databaseConnections.id, req.params.id)).get()
        if (!row) { res.status(404).json({ error: 'Not found' }); return }
        const { decrypt } = await import('../lib/crypto.js')
        dbType = row.type || 'mysql'
        config = { host: row.host, port: row.port, username: row.username, password: row.passwordEncrypted ? decrypt(row.passwordEncrypted) : '' }
      }
      const ok = await manager.connect('__test__', dbType, config)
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
      const password = row.passwordEncrypted ? decrypt(row.passwordEncrypted) : ''
      const config: any = { host: row.host, port: row.port, username: row.username, password, database: row.defaultDatabase || undefined }
      // SSH tunnel
      if (row.sshConnectionId) {
        try {
          const sshRow: any = db.select().from(schema.connections).where(eq(schema.connections.id, row.sshConnectionId)).get()
          if (sshRow) {
            const sshPass = sshRow.passwordEncrypted ? decrypt(sshRow.passwordEncrypted) : ''
            const localPort = await manager.ssh.open(row.id, {
              sshHost: sshRow.host, sshPort: sshRow.port, sshUsername: sshRow.username,
              sshPassword: sshPass, remoteHost: row.host, remotePort: row.port,
            })
            config.host = '127.0.0.1'
            config.port = localPort
          }
        } catch { /* tunnel failed, try direct */ }
      }
      const ok = await manager.connect(req.params.id, row.type || 'mysql', config)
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
      const row = db.select().from(schema.databaseConnections).where(eq(schema.databaseConnections.id, req.params.id)).get()
      if (!row) { res.status(404).json({ error: 'Not found' }); return }
      const schemas = await manager.getDatabases(req.params.id, row.type || 'mysql')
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
      const row = db.select().from(schema.databaseConnections).where(eq(schema.databaseConnections.id, req.params.id)).get()
      if (!row) { res.status(404).json({ error: 'Not found' }); return }
      const tables = await manager.getTables(req.params.id, row.type || 'mysql', database)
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
      const row = db.select().from(schema.databaseConnections).where(eq(schema.databaseConnections.id, req.params.id)).get()
      if (!row) { res.status(404).json({ error: 'Not found' }); return }
      const columns = await manager.getColumns(req.params.id, row.type || 'mysql', database, table)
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
      const row = db.select().from(schema.databaseConnections).where(eq(schema.databaseConnections.id, req.params.id)).get()
      if (!row) { res.status(404).json({ error: 'Not found' }); return }
      const data = await manager.getTableData(req.params.id, row.type || 'mysql', database, table, page, pageSize)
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
      const row = db.select().from(schema.databaseConnections).where(eq(schema.databaseConnections.id, req.params.id)).get()
      if (!row) { res.status(404).json({ error: 'Not found' }); return }
      const result = await manager.query(req.params.id, row.type || 'mysql', sql, database)
      res.json(result)
    } catch (err: any) {
      const message = typeof err === 'string' ? err : err?.message || 'Query failed'
      res.status(400).json({ error: message })
    }
  })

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

  // Export query results as CSV/JSON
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
    hasPassword: !!row.passwordEncrypted,
    defaultDatabase: row.defaultDatabase || null,
    sshConnectionId: row.sshConnectionId || null,
    groupName: row.groupName || 'Default',
    sortOrder: row.sortOrder || 0,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}
