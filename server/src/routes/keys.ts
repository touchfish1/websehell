import { Router } from 'express'
import { v4 as uuid } from 'uuid'
import { encrypt } from '../lib/crypto.js'

export function createKeysRouter(db: any, schema: any) {
  const router = Router()

  router.get('/', (_req, res) => {
    const rows = db.select().from(schema.sshKeys).all()
    res.json(rows.map((r: any) => ({ id: r.id, name: r.name, createdAt: r.created_at })))
  })

  router.post('/', (req, res) => {
    const { name, privateKey } = req.body
    const now = new Date().toISOString()
    const data = {
      id: uuid(),
      name,
      private_key_encrypted: encrypt(privateKey),
      created_at: now,
    }
    db.insert(schema.sshKeys).values(data).run()
    res.status(201).json({ id: data.id, name: data.name, createdAt: data.created_at })
  })

  router.delete('/:id', (req, res) => {
    db.delete(schema.sshKeys).where({ id: req.params.id }).run()
    res.status(204).send()
  })

  return router
}
