import { Client, ClientChannel } from 'ssh2'
import { SSHCredentials, buildConnectConfig } from './auth.js'
import { EventEmitter } from 'events'

export class SSHSession extends EventEmitter {
  private client: Client
  private channel: ClientChannel | null = null
  private _sessionId: string
  private authenticated = false

  constructor(public readonly sessionId: string) {
    super()
    this._sessionId = sessionId
    this.client = new Client()
  }

  async connect(credentials: SSHCredentials): Promise<void> {
    return new Promise((resolve, reject) => {
      const config = buildConnectConfig(credentials)

      this.client.on('ready', () => {
        this.client.shell({ term: 'xterm-256color', cols: 80, rows: 24 }, (err, channel) => {
          if (err) { reject(err); return }
          this.channel = channel
          this.authenticated = true

          channel.on('data', (data: Buffer) => {
            this.emit('data', data.toString('utf-8'))
          })

          channel.stderr.on('data', (data: Buffer) => {
            this.emit('data', data.toString('utf-8'))
          })

          channel.on('close', () => {
            this.authenticated = false
            this.emit('close')
            this.cleanup()
          })

          resolve()
        })
      })

      this.client.on('error', (err) => {
        try { this.emit('error', err) } catch { /* no error listener yet */ }
        reject(err)
      })

      this.client.on('close', () => {
        this.authenticated = false
        this.emit('close')
        this.cleanup()
      })

      this.client.connect(config)
    })
  }

  write(data: string): void {
    if (this.channel && this.authenticated) {
      this.channel.write(data)
    }
  }

  resize(cols: number, rows: number): void {
    if (this.channel && this.authenticated) {
      this.channel.setWindow(rows, cols, 0, 0)
    }
  }

  async close(): Promise<void> {
    if (this.channel) {
      this.channel.close()
    }
    this.client.end()
    this.cleanup()
  }

  private cleanup(): void {
    this.channel = null
    this.authenticated = false
    this.removeAllListeners()
  }

  get isConnected(): boolean {
    return this.authenticated
  }
}
