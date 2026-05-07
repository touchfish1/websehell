import Redis from 'ioredis'

interface RedisConfig { host: string; port: number; username?: string; password?: string; db?: number }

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
    const [nextCursor, keys] = await this.getClient(id).scan(cursor, 'MATCH', pattern || '*', 'COUNT', count)
    return { keys, cursor: nextCursor }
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
      case 'string': return await client.get(key)
      case 'hash': return await client.hgetall(key)
      case 'list': return await client.lrange(key, 0, -1)
      case 'set': return await client.smembers(key)
      case 'zset': return await client.zrange(key, 0, -1, 'WITHSCORES')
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
