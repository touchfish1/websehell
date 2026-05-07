import Redis from 'ioredis'
import { Buffer } from 'buffer'

interface RedisConfig { host: string; port: number; username?: string; password?: string; db?: number }

function isJDKSerialized(buf: Buffer): boolean {
  return buf.length >= 4 && buf[0] === 0xAC && buf[1] === 0xED
}

function tryDecodeJDKString(buf: Buffer): string | null {
  // JDK serialization: header (AC ED 00 05) + TC_STRING (0x74) + 2-byte length + UTF-8 content
  // Search for TC_STRING entries in the byte stream
  if (buf.length < 6) return null
  let pos = 4 // skip header
  while (pos <= buf.length - 3) {
    if (buf[pos] === 0x74) {
      // TC_STRING found
      const len = buf.readUInt16BE(pos + 1)
      if (len > 0 && pos + 3 + len <= buf.length) {
        const str = buf.slice(pos + 3, pos + 3 + len).toString('utf8')
        if (str.length > 0) return str
      }
    }
    pos++
  }
  return null
}

function isBinaryContent(buf: Buffer): boolean {
  for (let i = 0; i < buf.length && i < 1024; i++) {
    const byte = buf[i]
    // Null byte or control characters (except tab, newline, carriage return)
    if (byte === 0 || (byte < 0x08) || (byte > 0x0D && byte < 0x20)) {
      return true
    }
  }
  return false
}

function formatBuffer(buf: Buffer | null | undefined): any {
  if (buf === null || buf === undefined) return null
  if (buf.length === 0) return ''

  // JDK serialized
  if (isJDKSerialized(buf)) {
    const decoded = tryDecodeJDKString(buf)
    return {
      _encoding: 'jdk',
      hex: buf.toString('hex').toUpperCase(),
      decoded,
    }
  }

  // Try UTF-8 decode, check for binary content
  const str = buf.toString('utf8')
  if (isBinaryContent(buf)) {
    return {
      _encoding: 'binary',
      hex: buf.toString('hex').toUpperCase(),
    }
  }

  // Check for replacement character (invalid UTF-8 sequences)
  if (str.indexOf('�') >= 0) {
    return {
      _encoding: 'binary',
      hex: buf.toString('hex').toUpperCase(),
    }
  }

  return str
}

export class RedisManager {
  private clients = new Map<string, Redis>()

  async connect(id: string, config: RedisConfig): Promise<boolean> {
    this.disconnect(id)
    try {
      const client = new Redis({
        host: config.host, port: config.port,
        username: config.username, password: config.password,
        db: config.db || 0, connectTimeout: 10000, lazyConnect: true,
      })
      await client.connect()
      await client.ping()
      this.clients.set(id, client)
      return true
    } catch { return false }
  }

  disconnect(id: string): void {
    const client = this.clients.get(id)
    if (client) { client.disconnect(); this.clients.delete(id) }
  }

  private getClient(id: string): Redis {
    const client = this.clients.get(id)
    if (!client) throw new Error('Redis connection not found')
    return client
  }

  async getInfo(id: string): Promise<Record<string, string>> {
    const info = await this.getClient(id).info()
    const result: Record<string, string> = {}
    for (const line of info.split('\n')) {
      if (line.includes(':')) { const [k, ...v] = line.split(':'); result[k.trim()] = v.join(':').trim() }
    }
    return result
  }

  async scanKeys(id: string, pattern: string, cursor: string = '0', count: number = 50): Promise<{ keys: string[]; cursor: string }> {
    const client = this.getClient(id)
    const [nextCursor, keys] = await client.scanBuffer(cursor, 'MATCH', pattern || '*', 'COUNT', count)
    return {
      keys: (keys as Buffer[]).map(k => {
        const decoded = formatBuffer(k)
        if (typeof decoded === 'object' && decoded !== null) {
          return decoded.decoded || decoded.hex || k.toString('utf8')
        }
        return decoded as string
      }),
      cursor: String(nextCursor),
    }
  }

  async getKeyInfo(id: string, key: string): Promise<{ type: string; ttl: number; encoding: string; length: number }> {
    const client = this.getClient(id)
    const [type, ttl, encoding, strlen] = await Promise.all([
      client.type(key), client.ttl(key).then(t => t < 0 ? -1 : t),
      (client as any).object('encoding', key).catch(() => 'unknown'),
      client.strlen(key).catch(() => 0),
    ])
    return { type, ttl, encoding: String(encoding), length: strlen as number }
  }

  async getValue(id: string, key: string, type: string): Promise<any> {
    const client = this.getClient(id)
    switch (type) {
      case 'string': {
        const buf = await client.getBuffer(key)
        return formatBuffer(buf)
      }
      case 'hash': {
        const raw = await client.hgetallBuffer(key)
        const result: Record<string, any> = {}
        for (const [field, val] of Object.entries(raw)) {
          result[field] = formatBuffer(val as Buffer)
        }
        return result
      }
      case 'list': {
        const items = await client.lrangeBuffer(key, 0, -1)
        return (items as Buffer[]).map(buf => formatBuffer(buf))
      }
      case 'set': {
        const members = await client.smembersBuffer(key)
        return (members as Buffer[]).map(buf => formatBuffer(buf))
      }
      case 'zset': {
        const items = await client.zrangeBuffer(key, 0, -1, 'WITHSCORES')
        const result: any[] = []
        for (let i = 0; i < (items as Buffer[]).length; i += 2) {
          result.push({
            member: formatBuffer(items[i] as Buffer),
            score: (items[i + 1] as Buffer).toString(),
          })
        }
        return result
      }
      case 'stream': return await client.xrange(key, '-', '+')
      default: return null
    }
  }

  async setString(id: string, key: string, value: string, ttl?: number): Promise<void> {
    const client = this.getClient(id)
    if (ttl && ttl > 0) await client.set(key, value, 'EX', ttl)
    else await client.set(key, value)
  }

  async deleteKey(id: string, key: string): Promise<void> {
    await this.getClient(id).del(key)
  }

  async executeCommand(id: string, cmd: string, args: string[]): Promise<any> {
    const client = this.getClient(id)
    return await (client as any)[cmd](...args)
  }

  destroyAll(): void {
    for (const [, client] of this.clients) client.disconnect()
    this.clients.clear()
  }
}
