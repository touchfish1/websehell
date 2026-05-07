import { Router } from 'express'

export function createSettingsRouter(db: any, schema: any) {
  const router = Router()

  router.get('/', (_req, res) => {
    const rows = db.select().from(schema.settings).all()
    const settings: Record<string, string> = {}
    for (const row of rows) settings[row.key] = row.value
    res.json({
      theme: settings.theme || 'dark',
      fontSize: parseInt(settings.fontSize || '14'),
      fontFamily: settings.fontFamily || 'Menlo, Monaco, monospace',
      keepAliveInterval: parseInt(settings.keepAliveInterval || '10000'),
    })
  })

  router.put('/', (req, res) => {
    const body = req.body
    for (const [key, value] of Object.entries(body)) {
      const existing = db.select().from(schema.settings).where({ key }).get()
      if (existing) {
        db.update(schema.settings).set({ value: String(value) }).where({ key }).run()
      } else {
        db.insert(schema.settings).values({ key, value: String(value) }).run()
      }
    }
    res.json({ ok: true })
  })

  return router
}
