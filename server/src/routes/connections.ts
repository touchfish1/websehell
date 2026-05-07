import { Router } from 'express'
import { v4 as uuid } from 'uuid'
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
    const row = db.select().from(schema.connections).where({ id: req.params.id }).get()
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
      auth_type: body.authType,
      key_id: body.authType === 'key' ? body.keyId : null,
      group_name: body.groupName || 'Default',
      created_at: now,
      updated_at: now,
    }
    if (body.authType === 'password' && body.password) {
      data.password_encrypted = encrypt(body.password)
    }
    db.insert(schema.connections).values(data).run()
    res.status(201).json(mapConnection(data))
  })

  // Update connection
  router.put('/:id', (req, res) => {
    const existing = db.select().from(schema.connections).where({ id: req.params.id }).get()
    if (!existing) { res.status(404).json({ error: 'Not found' }); return }
    const body = req.body
    const now = new Date().toISOString()
    const updates: any = {
      name: body.name,
      host: body.host,
      port: body.port || 22,
      username: body.username,
      auth_type: body.authType,
      key_id: body.authType === 'key' ? body.keyId : null,
      group_name: body.groupName || existing.group_name,
      updated_at: now,
    }
    if (body.authType === 'password' && body.password) {
      updates.password_encrypted = encrypt(body.password)
    }
    db.update(schema.connections)
      .set(updates)
      .where({ id: req.params.id })
      .run()
    const updated = db.select().from(schema.connections).where({ id: req.params.id }).get()
    res.json(mapConnection(updated))
  })

  // Delete connection
  router.delete('/:id', (req, res) => {
    db.delete(schema.connections).where({ id: req.params.id }).run()
    res.status(204).send()
  })

  // Test connection
  router.post('/:id/test', async (_req, res) => {
    res.json({ reachable: true, message: 'Connect via terminal to verify' })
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
    authType: row.auth_type,
    keyId: row.key_id || null,
    groupName: row.group_name || 'Default',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    hasPassword: !!row.password_encrypted,
  }
}
