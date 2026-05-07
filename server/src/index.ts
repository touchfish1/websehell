import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import http from 'http'
import path from 'path'
import fs from 'fs'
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
import { DatabaseManager } from './db/database-manager.js'
import { createDatabaseRouter } from './routes/database.js'
import { SFTPManager } from './ssh/sftp-manager.js'
import { createSFTPRouter } from './routes/sftp.js'

// Ensure SERVER_SECRET is set
ensureSecret()

const PORT = parseInt(process.env.SERVER_PORT || '5003')
const sessionManager = new SessionManager()
const dbManager = new DatabaseManager()
const sftpManager = new SFTPManager()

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
  app.use('/api/databases', createDatabaseRouter(db, schema, dbManager))
  app.use('/api/sftp', createSFTPRouter(db, schema, sftpManager))

  // Production: serve built client static files
  const publicDir = path.join(process.cwd(), 'public')
  if (fs.existsSync(publicDir)) {
    app.use(express.static(publicDir))
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/ws')) return next()
      res.sendFile(path.join(publicDir, 'index.html'))
    })
  }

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
    console.log('\nShutting down...')
    sessionManager.destroyAll()
    dbManager.destroyAll()
    sftpManager.destroyAll()
    server.close()
    // Give db save interval a chance to flush, then exit
    setTimeout(() => process.exit(0), 500)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
  process.on('SIGBREAK', shutdown)
}

main().catch((err) => {
  console.error('Failed to start server:', err)
  process.exit(1)
})
