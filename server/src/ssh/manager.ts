import { SSHSession } from './session.js'
import { SSHCredentials } from './auth.js'
import { v4 as uuid } from 'uuid'

interface ManagedSession {
  session: SSHSession
  createdAt: Date
  timeoutHandle?: NodeJS.Timeout
}

export class SessionManager {
  private sessions = new Map<string, ManagedSession>()
  private disconnectTimeoutMs: number

  constructor(disconnectTimeoutMs = 60_000) {
    this.disconnectTimeoutMs = disconnectTimeoutMs
  }

  async createSession(credentials: SSHCredentials): Promise<SSHSession> {
    const sessionId = uuid()
    const session = new SSHSession(sessionId)

    const managed: ManagedSession = { session, createdAt: new Date() }
    this.sessions.set(sessionId, managed)

    session.on('close', () => {
      this.sessions.delete(sessionId)
    })

    await session.connect(credentials)
    return session
  }

  getSession(sessionId: string): SSHSession | undefined {
    return this.sessions.get(sessionId)?.session
  }

  async destroySession(sessionId: string): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (!managed) return
    if (managed.timeoutHandle) clearTimeout(managed.timeoutHandle)
    this.sessions.delete(sessionId)
    try { await managed.session.close() } catch { /* ignore */ }
  }

  scheduleDisconnect(sessionId: string): void {
    const managed = this.sessions.get(sessionId)
    if (!managed) return
    managed.timeoutHandle = setTimeout(() => {
      this.destroySession(sessionId)
    }, this.disconnectTimeoutMs)
  }

  cancelDisconnect(sessionId: string): void {
    const managed = this.sessions.get(sessionId)
    if (!managed) return
    if (managed.timeoutHandle) clearTimeout(managed.timeoutHandle)
    managed.timeoutHandle = undefined
  }

  destroyAll(): void {
    for (const [id] of this.sessions) {
      this.destroySession(id)
    }
  }

  get activeCount(): number {
    return this.sessions.size
  }
}
