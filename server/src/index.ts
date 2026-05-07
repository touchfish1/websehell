import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import http from 'http'
import { WebSocketServer } from 'ws'
import { eq } from 'drizzle-orm'
import { initDatabase } from './db/index.js'
import * as schema from './db/schema.js'
import { createConnectionsRouter } from './routes/connections.js'
import { createKeysRouter } from './routes/keys.js'
import { createSettingsRouter } from './routes/settings.js'
import { setupWebSocket } from './ws/handler.js'
import { SessionManager } from './ssh/manager.js'
import { errorHandler } from './middleware/error.js'
import { decrypt } from './lib/crypto.js'
import { ensureSecret } from './ensure-secret.js'

// Ensure SERVER_SECRET is set
ensureSecret()

const PORT = parseInt(process.env.SERVER_PORT || '3001')
const sessionManager = new SessionManager()

async function main() {
  // Init DB (async — loads sql.js WASM)
  const db = await initDatabase()

  const app = express()
  app.use(cors())
  app.use(express.json())

  // API routes
  app.use('/api/connections', createConnectionsRouter(db, schema))
  app.use('/api/keys', createKeysRouter(db, schema))
  app.use('/api/settings', createSettingsRouter(db, schema))

  app.use(errorHandler)

  const server = http.createServer(app)

  // Setup WebSocket
  const wss = new WebSocketServer({ server, path: '/ws' })
  setupWebSocket(
    wss,
    sessionManager,
    (connectionId) => {
      const row: any = db.select().from(schema.connections).where(eq(schema.connections.id, connectionId)).get()
      return row || undefined
    },
    (keyId) => {
      const row: any = db.select().from(schema.sshKeys).where(eq(schema.sshKeys.id, keyId)).get()
      if (!row) return null
      try { return decrypt(row.private_key_encrypted) } catch { return null }
    }
  )

  server.listen(PORT, () => {
    console.log(`WebShell server running on http://localhost:${PORT}`)
  })

  // Graceful shutdown
  const shutdown = () => {
    sessionManager.destroyAll()
    server.close()
    process.exit(0)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

main().catch((err) => {
  console.error('Failed to start server:', err)
  process.exit(1)
})
