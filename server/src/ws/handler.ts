import { WebSocketServer, WebSocket } from 'ws'
import { IncomingMessage } from 'http'
import { SessionManager } from '../ssh/manager.js'
import { SSHCredentials } from '../ssh/auth.js'
import { decrypt } from '../lib/crypto.js'

interface ConnectionRecord {
  id: string
  host: string
  port: number
  username: string
  auth_type: string
  key_id: string | null
  password_encrypted: string | null
}

export function setupWebSocket(
  wss: WebSocketServer,
  sessionManager: SessionManager,
  getConnection: (id: string) => ConnectionRecord | undefined,
  getPrivateKey: (id: string) => string | null,
) {
  wss.on('connection', async (ws: WebSocket, req: IncomingMessage) => {
    const url = new URL(req.url || '', 'http://localhost')
    const connectionId = url.searchParams.get('connectionId')
    if (!connectionId) {
      ws.close(4000, 'Missing connectionId')
      return
    }

    const conn = getConnection(connectionId)
    if (!conn) {
      ws.close(4004, 'Connection not found')
      return
    }

    try {
      const credentials: SSHCredentials = {
        host: conn.host,
        port: conn.port,
        username: conn.username,
      }

      if (conn.auth_type === 'password' && conn.password_encrypted) {
        credentials.password = decrypt(conn.password_encrypted)
      } else if (conn.auth_type === 'key' && conn.key_id) {
        const keyData = getPrivateKey(conn.key_id)
        if (keyData) credentials.privateKey = keyData
      }

      const session = await sessionManager.createSession(credentials)

      const eventMsg = JSON.stringify({ type: 'connected', sessionId: session.sessionId })
      ws.send(eventMsg)

      session.on('data', (data: string) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(data)
        }
      })

      session.on('error', (err) => {
        const msg = JSON.stringify({ type: 'error', message: err.message })
        if (ws.readyState === WebSocket.OPEN) ws.send(msg)
      })

      session.on('close', () => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'closed', message: 'Session closed' }))
          ws.close()
        }
      })

      ws.on('message', (data: Buffer) => {
        // Check if it's a JSON control message (starts with '{')
        if (data.length > 0 && data[0] === 0x7b) {
          try {
            const msg = JSON.parse(data.toString())
            if (msg.type === 'resize') {
              session.resize(msg.cols, msg.rows)
            } else if (msg.type === 'keepalive') {
              sessionManager.cancelDisconnect(session.sessionId)
            }
          } catch { /* binary data, treat as input */ }
        } else {
          session.write(data.toString())
        }
      })

      ws.on('close', () => {
        sessionManager.scheduleDisconnect(session.sessionId)
      })

      ws.on('error', () => {
        sessionManager.scheduleDisconnect(session.sessionId)
      })

    } catch (err: any) {
      const msg = JSON.stringify({ type: 'error', message: err.message })
      if (ws.readyState === WebSocket.OPEN) ws.send(msg)
    }
  })
}
