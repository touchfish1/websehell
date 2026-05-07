import { Router } from 'express'
import { v4 as uuid } from 'uuid'
import { eq } from 'drizzle-orm'
import { encrypt } from '../lib/crypto.js'

export function createConnectionsRouter(db: any, schema: any) {
  const router = Router()

  // List all connections
  router.get('/', (_req, res) => {
    const rows = db.select().from(schema.connections).all()
    res.json(rows.map(mapConnection))
  })

  // Get single connection
  router.get('/:id', (req, res) => {
    const row = db.select().from(schema.connections).where(eq(schema.connections.id, req.params.id)).get()
    if (!row) { res.status(404).json({ error: 'Not found' }); return }
    res.json(mapConnection(row))
  })

  // Create connection
  router.post('/', (req, res) => {
    const body = req.body
    const now = new Date().toISOString()
    const data: any = {
      id: uuid(),
      name: body.name,
      host: body.host,
      port: body.port || 22,
      username: body.username,
      authType: body.authType,
      keyId: body.authType === 'key' ? body.keyId : null,
      groupName: body.groupName || 'Default',
      isPinned: body.isPinned ? 1 : 0,
      sortOrder: body.sortOrder || 0,
      groupColor: body.groupColor || null,
      groupIcon: body.groupIcon || null,
      createdAt: now,
      updatedAt: now,
    }
    if (body.authType === 'password' && body.password) {
      data.passwordEncrypted = encrypt(body.password)
    }
    db.insert(schema.connections).values(data).run()
    res.status(201).json(mapConnection(data))
  })

  // Update connection
  router.put('/:id', async (req, res, next) => {
    try {
      const existing = db.select().from(schema.connections).where(eq(schema.connections.id, req.params.id)).get()
      if (!existing) { res.status(404).json({ error: 'Not found' }); return }
      const body = req.body
      const now = new Date().toISOString()
      const updates: any = {
        name: body.name,
        host: body.host,
        port: body.port || 22,
        username: body.username,
        authType: body.authType,
        keyId: body.authType === 'key' ? body.keyId : null,
        groupName: body.groupName || existing.groupName,
        isPinned: body.isPinned !== undefined ? (body.isPinned ? 1 : 0) : existing.isPinned,
        sortOrder: body.sortOrder !== undefined ? body.sortOrder : existing.sortOrder,
        groupColor: body.groupColor !== undefined ? body.groupColor : existing.groupColor,
        groupIcon: body.groupIcon !== undefined ? body.groupIcon : existing.groupIcon,
        updatedAt: now,
      }
      if (body.authType === 'password' && body.password) {
        updates.passwordEncrypted = encrypt(body.password)
      }
      db.update(schema.connections)
        .set(updates)
        .where(eq(schema.connections.id, req.params.id))
        .run()
      const updated = db.select().from(schema.connections).where(eq(schema.connections.id, req.params.id)).get()
      res.json(mapConnection(updated))
    } catch (err: any) {
      next(err)
    }
  })

  // Delete connection
  router.delete('/:id', (req, res) => {
    db.delete(schema.connections).where(eq(schema.connections.id, req.params.id)).run()
    res.status(204).send()
  })

  // Test connection
  router.post('/:id/test', async (_req, res) => {
    res.json({ reachable: true, message: 'Connect via terminal to verify' })
  })

  // Export all connections as JSON
  router.post('/export', (_req, res) => {
    const rows = db.select().from(schema.connections).all()
    res.json({ version: 1, exportedAt: new Date().toISOString(), connections: rows })
  })

  // Import connections from JSON
  router.post('/import', (req, res) => {
    const data = req.body
    if (!data.connections || !Array.isArray(data.connections)) {
      res.status(400).json({ error: 'Invalid format' })
      return
    }
    let imported = 0
    for (const conn of data.connections) {
      const existing = db.select().from(schema.connections).where(eq(schema.connections.id, conn.id)).get()
      if (!existing) {
        db.insert(schema.connections).values({
          id: conn.id,
          name: conn.name,
          host: conn.host,
          port: conn.port || 22,
          username: conn.username,
          authType: conn.authType || 'password',
          keyId: conn.authType === 'key' ? conn.keyId : null,
          passwordEncrypted: conn.passwordEncrypted || null,
          groupName: conn.groupName || 'Default',
          isPinned: conn.isPinned ? 1 : 0,
          sortOrder: conn.sortOrder || 0,
          groupColor: conn.groupColor || null,
          groupIcon: conn.groupIcon || null,
          createdAt: conn.createdAt || new Date().toISOString(),
          updatedAt: conn.updatedAt || new Date().toISOString(),
        }).run()
        imported++
      }
    }
    res.json({ imported, skipped: data.connections.length - imported })
  })

  return router
}

function mapConnection(row: any) {
  return {
    id: row.id,
    name: row.name,
    host: row.host,
    port: row.port,
    username: row.username,
    authType: row.authType,
    keyId: row.keyId || null,
    groupName: row.groupName || 'Default',
    isPinned: !!row.isPinned,
    sortOrder: row.sortOrder || 0,
    groupColor: row.groupColor || null,
    groupIcon: row.groupIcon || null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    hasPassword: !!row.passwordEncrypted,
  }
}
