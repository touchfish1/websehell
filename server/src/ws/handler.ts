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
  authType: string
  keyId: string | null
  passwordEncrypted: string | null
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

      if (conn.authType === 'password' && conn.passwordEncrypted) {
        credentials.password = decrypt(conn.passwordEncrypted)
      } else if (conn.authType === 'key' && conn.keyId) {
        const keyData = getPrivateKey(conn.keyId)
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

      ws.on('message', (data: string | Buffer) => {
        const text = typeof data === 'string' ? data : Buffer.isBuffer(data) ? data.toString() : ''
        if (text.length > 0 && text[0] === '{') {
          try {
            const msg = JSON.parse(text)
            if (msg.type === 'resize') {
              session.resize(msg.cols, msg.rows)
              return
            } else if (msg.type === 'keepalive') {
              sessionManager.cancelDisconnect(session.sessionId)
              return
            }
          } catch { /* not JSON, treat as terminal input */ }
        }
        session.write(text)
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
