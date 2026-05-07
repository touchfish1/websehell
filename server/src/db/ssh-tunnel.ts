import { Client as SSHClient } from 'ssh2'
import { createServer } from 'net'
import type { Server } from 'net'

interface TunnelConfig {
  sshHost: string
  sshPort: number
  sshUsername: string
  sshPassword?: string
  sshPrivateKey?: string
  remoteHost: string
  remotePort: number
}

export class SSHTunnelManager {
  private tunnels = new Map<string, { server: Server; localPort: number }>()
  private nextPort = 20000

  async open(id: string, config: TunnelConfig): Promise<number> {
    await this.close(id)
    const localPort = this.nextPort++
    const sshClient = new SSHClient()

    return new Promise((resolve, reject) => {
      sshClient.on('ready', () => {
        sshClient.forwardOut('127.0.0.1', localPort, config.remoteHost, config.remotePort, (err, stream) => {
          if (err) { sshClient.end(); reject(err); return }
          const server = createServer((socket) => {
            stream.pipe(socket)
            socket.pipe(stream)
          })
          server.listen(localPort, '127.0.0.1', () => {
            this.tunnels.set(id, { server, localPort })
            resolve(localPort)
          })
          server.on('error', reject)
        })
      })
      sshClient.on('error', reject)

      if (config.sshPrivateKey) {
        sshClient.connect({
          host: config.sshHost,
          port: config.sshPort,
          username: config.sshUsername,
          privateKey: config.sshPrivateKey,
        })
      } else {
        sshClient.connect({
          host: config.sshHost,
          port: config.sshPort,
          username: config.sshUsername,
          password: config.sshPassword,
        })
      }
    })
  }

  async close(id: string): Promise<void> {
    const existing = this.tunnels.get(id)
    if (existing) {
      existing.server.close()
      this.tunnels.delete(id)
    }
  }

  destroyAll(): void {
    for (const [id] of this.tunnels) {
      this.close(id)
    }
  }
}
