import { Router } from 'express'
import { v4 as uuid } from 'uuid'
import { eq } from 'drizzle-orm'
import { encrypt } from '../lib/crypto.js'

export function createKeysRouter(db: any, schema: any) {
  const router = Router()

  router.get('/', (_req, res) => {
    const rows = db.select().from(schema.sshKeys).all()
    res.json(rows.map((r: any) => ({ id: r.id, name: r.name, createdAt: r.createdAt })))
  })

  router.post('/', (req, res) => {
    const { name, privateKey } = req.body
    const now = new Date().toISOString()
    const data = {
      id: uuid(),
      name,
      privateKeyEncrypted: encrypt(privateKey),
      createdAt: now,
    }
    db.insert(schema.sshKeys).values(data).run()
    res.status(201).json({ id: data.id, name: data.name, createdAt: data.createdAt })
  })

  router.delete('/:id', (req, res) => {
    db.delete(schema.sshKeys).where(eq(schema.sshKeys.id, req.params.id)).run()
    res.status(204).send()
  })

  return router
}
