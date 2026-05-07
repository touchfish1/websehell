import { Client, SFTPWrapper } from 'ssh2'
import path from 'path'
import { buildConnectConfig, SSHCredentials } from './auth.js'

interface ManagedSFTP {
  client: Client
  sftp: SFTPWrapper
}

interface SFTPEntryAttrs {
  mode: number; size: number; uid: number; gid: number;
  atime: number; mtime: number;
  isDirectory: boolean; isFile: boolean; isSymbolicLink: boolean;
}

interface SFTPEntry {
  filename: string; longname: string; attrs: SFTPEntryAttrs;
}

interface SFTPFileSearchResult {
  path: string; filename: string;
  attrs: { size: number; mtime: number; isDirectory: boolean };
}

export class SFTPManager {
  private connections = new Map<string, ManagedSFTP>()

  async connect(id: string, credentials: SSHCredentials): Promise<void> {
    if (this.connections.has(id)) {
      await this.disconnect(id)
    }

    const client = new Client()

    await new Promise<void>((resolve, reject) => {
      client.on('ready', () => {
        client.sftp((err, sftp) => {
          if (err) {
            client.end()
            reject(err)
            return
          }
          this.connections.set(id, { client, sftp })
          resolve()
        })
      })
      client.on('error', (err) => {
        reject(err)
      })
      client.connect(buildConnectConfig(credentials))
    })
  }

  async disconnect(id: string): Promise<void> {
    const managed = this.connections.get(id)
    if (!managed) return
    try {
      managed.sftp.end()
    } catch { /* ignore */ }
    try {
      managed.client.end()
    } catch { /* ignore */ }
    this.connections.delete(id)
  }

  destroyAll(): void {
    for (const [id] of this.connections) {
      this.disconnect(id)
    }
  }

  isConnected(id: string): boolean {
    return this.connections.has(id)
  }

  private get(id: string): ManagedSFTP {
    const managed = this.connections.get(id)
    if (!managed) throw new Error('SFTP not connected')
    return managed
  }

  async listDir(id: string, dirPath: string): Promise<{ entries: SFTPEntry[]; path: string }> {
    const { sftp } = this.get(id)
    const normalized = path.posix.normalize(dirPath)
    const entries = await new Promise<any[]>((resolve, reject) => {
      sftp.readdir(normalized, (err, list) => {
        if (err) reject(err)
        else resolve(list)
      })
    })
    return {
      path: normalized,
      entries: entries.map((e) => ({
        filename: e.filename,
        longname: e.longname,
        attrs: {
          mode: e.attrs.mode,
          size: e.attrs.size,
          uid: e.attrs.uid,
          gid: e.attrs.gid,
          atime: e.attrs.atime,
          mtime: e.attrs.mtime,
          isDirectory: (e.attrs.mode & 0o40000) !== 0,
          isFile: (e.attrs.mode & 0o100000) !== 0,
          isSymbolicLink: (e.attrs.mode & 0o120000) === 0o120000,
        },
      })),
    }
  }

  async stat(id: string, filePath: string): Promise<SFTPEntryAttrs & { name: string }> {
    const { sftp } = this.get(id)
    const normalized = path.posix.normalize(filePath)
    const stat = await new Promise<any>((resolve, reject) => {
      sftp.stat(normalized, (err, s) => {
        if (err) reject(err)
        else resolve(s)
      })
    })
    const name = normalized.split('/').filter(Boolean).pop() || '/'
    return {
      name,
      mode: stat.mode,
      size: stat.size,
      uid: stat.uid,
      gid: stat.gid,
      atime: stat.atime,
      mtime: stat.mtime,
      isDirectory: (stat.mode & 0o40000) !== 0,
      isFile: (stat.mode & 0o100000) !== 0,
      isSymbolicLink: (stat.mode & 0o120000) === 0o120000,
    }
  }

  async readFile(id: string, filePath: string): Promise<{ content: string; isBinary: boolean }> {
    const { sftp } = this.get(id)
    const normalized = path.posix.normalize(filePath)
    const buffer = await new Promise<Buffer>((resolve, reject) => {
      sftp.readFile(normalized, {}, (err, data) => {
        if (err) reject(err)
        else resolve(data)
      })
    })
    const isBinary = isBinaryBuffer(buffer)
    const content = isBinary ? buffer.toString('base64') : buffer.toString('utf8')
    return { content, isBinary }
  }

  async writeFile(id: string, filePath: string, content: string): Promise<void> {
    const { sftp } = this.get(id)
    const normalized = path.posix.normalize(filePath)
    await new Promise<void>((resolve, reject) => {
      sftp.writeFile(normalized, Buffer.from(content, 'utf8'), {}, (err) => {
        if (err) reject(err)
        else resolve()
      })
    })
  }

  async rename(id: string, source: string, destination: string): Promise<void> {
    const { sftp } = this.get(id)
    const src = path.posix.normalize(source)
    const dest = path.posix.normalize(destination)
    await new Promise<void>((resolve, reject) => {
      sftp.rename(src, dest, (err) => {
        if (err) reject(err)
        else resolve()
      })
    })
  }

  async deleteFile(id: string, filePath: string): Promise<void> {
    const { sftp } = this.get(id)
    const normalized = path.posix.normalize(filePath)
    await new Promise<void>((resolve, reject) => {
      sftp.unlink(normalized, (err) => {
        if (err) reject(err)
        else resolve()
      })
    })
  }

  async deleteDir(id: string, dirPath: string): Promise<void> {
    const { sftp } = this.get(id)
    const normalized = path.posix.normalize(dirPath)
    await new Promise<void>((resolve, reject) => {
      sftp.rmdir(normalized, (err) => {
        if (err) reject(err)
        else resolve()
      })
    })
  }

  async mkdir(id: string, dirPath: string): Promise<void> {
    const { sftp } = this.get(id)
    const normalized = path.posix.normalize(dirPath)
    await new Promise<void>((resolve, reject) => {
      sftp.mkdir(normalized, { mode: 0o755 }, (err) => {
        if (err) reject(err)
        else resolve()
      })
    })
  }

  async chmod(id: string, filePath: string, mode: number): Promise<void> {
    const { sftp } = this.get(id)
    const normalized = path.posix.normalize(filePath)
    await new Promise<void>((resolve, reject) => {
      sftp.chmod(normalized, mode, (err) => {
        if (err) reject(err)
        else resolve()
      })
    })
  }

  async createFile(id: string, filePath: string): Promise<void> {
    const { sftp } = this.get(id)
    const normalized = path.posix.normalize(filePath)
    await new Promise<void>((resolve, reject) => {
      sftp.writeFile(normalized, Buffer.alloc(0), {}, (err) => {
        if (err) reject(err)
        else resolve()
      })
    })
  }

  createReadStream(id: string, filePath: string): NodeJS.ReadableStream {
    const { sftp } = this.get(id)
    return sftp.createReadStream(path.posix.normalize(filePath))
  }

  createWriteStream(id: string, filePath: string): NodeJS.WritableStream {
    const { sftp } = this.get(id)
    return sftp.createWriteStream(path.posix.normalize(filePath))
  }

  async searchFiles(id: string, dirPath: string, pattern: string, maxDepth = 3, maxResults = 50): Promise<SFTPFileSearchResult[]> {
    const results: SFTPFileSearchResult[] = []
    await this.searchRecursive(id, path.posix.normalize(dirPath), pattern, 0, maxDepth, maxResults, results)
    return results
  }

  private async searchRecursive(
    id: string,
    dirPath: string,
    pattern: string,
    depth: number,
    maxDepth: number,
    maxResults: number,
    results: SFTPFileSearchResult[]
  ): Promise<void> {
    if (depth > maxDepth || results.length >= maxResults) return
    const { sftp } = this.get(id)

    let entries: any[]
    try {
      entries = await new Promise<any[]>((resolve, reject) => {
        sftp.readdir(dirPath, (err, list) => {
          if (err) reject(err)
          else resolve(list)
        })
      })
    } catch {
      return
    }

    for (const entry of entries) {
      if (results.length >= maxResults) break
      const isDir = (entry.attrs.mode & 0o40000) !== 0
      const lowerName = entry.filename.toLowerCase()
      const lowerPattern = pattern.toLowerCase()

      if (lowerName.includes(lowerPattern)) {
        results.push({
          path: path.posix.join(dirPath, entry.filename),
          filename: entry.filename,
          attrs: {
            size: entry.attrs.size,
            mtime: entry.attrs.mtime,
            isDirectory: isDir,
          },
        })
      }

      if (isDir && depth < maxDepth) {
        await this.searchRecursive(id, path.posix.join(dirPath, entry.filename), pattern, depth + 1, maxDepth, maxResults, results)
      }
    }
  }
}

function isBinaryBuffer(buf: Buffer): boolean {
  // Check first 8KB for null bytes to detect binary
  const len = Math.min(buf.length, 8192)
  for (let i = 0; i < len; i++) {
    if (buf[i] === 0) return true
  }
  return false
}
