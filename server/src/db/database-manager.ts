import { MySQLManager } from './mysql-manager.js'
import { PostgresManager } from './postgres-manager.js'
import { RedisManager } from './redis-manager.js'
import { SSHTunnelManager } from './ssh-tunnel.js'

// Local type definitions matching shared/types
interface QueryResult { columns: string[]; rows: any[][]; rowCount: number; affectedRows?: number; duration: number }
interface ColumnInfo { name: string; type: string; nullable: boolean; key: '' | 'PRI' | 'UNI' | 'MUL'; defaultValue: string | null; extra: string }
interface TableInfo { name: string; type: 'TABLE' | 'VIEW'; comment: string }
interface SchemaInfo { name: string }

export class DatabaseManager {
  mysql = new MySQLManager()
  postgres = new PostgresManager()
  redis = new RedisManager()
  ssh = new SSHTunnelManager()

  async connect(id: string, type: string, config: any): Promise<boolean> {
    if (type === 'redis') {
      return this.redis.connect(id, { host: config.host, port: config.port, username: config.username, password: config.password, db: config.database ? parseInt(config.database) : 0 })
    }
    if (type === 'postgresql') {
      return this.postgres.connect(id, { host: config.host, port: config.port, username: config.username, password: config.password, database: config.database })
    }
    return this.mysql.connect(id, { host: config.host, port: config.port, username: config.username, password: config.password, database: config.database })
  }

  disconnect(id: string): void {
    this.mysql.disconnect(id); this.postgres.disconnect(id); this.redis.disconnect(id); this.ssh.close(id)
  }

  async getDatabases(id: string, type: string): Promise<SchemaInfo[]> {
    if (type === 'mysql') return this.mysql.getDatabases(id)
    if (type === 'postgresql') return this.postgres.getDatabases(id)
    return []
  }

  async getTables(id: string, type: string, database: string): Promise<TableInfo[]> {
    if (type === 'mysql') return this.mysql.getTables(id, database)
    if (type === 'postgresql') return this.postgres.getTables(id, database)
    return []
  }

  async getColumns(id: string, type: string, database: string, table: string): Promise<ColumnInfo[]> {
    if (type === 'mysql') return this.mysql.getColumns(id, database, table)
    if (type === 'postgresql') return this.postgres.getColumns(id, database, table)
    return []
  }

  async query(id: string, type: string, sql: string, database?: string): Promise<QueryResult> {
    if (type === 'mysql') return this.mysql.query(id, sql, database)
    if (type === 'postgresql') return this.postgres.query(id, sql, database)
    throw new Error('Query not supported for this database type')
  }

  async getTableData(id: string, type: string, database: string, table: string, page: number, pageSize: number): Promise<{ columns: string[]; rows: any[][]; total: number }> {
    if (type === 'mysql') return this.mysql.getTableData(id, database, table, page, pageSize)
    if (type === 'postgresql') return this.postgres.getTableData(id, database, table, page, pageSize)
    throw new Error('Table data not supported for this database type')
  }

  destroyAll(): void {
    this.mysql.destroyAll(); this.postgres.destroyAll(); this.redis.destroyAll(); this.ssh.destroyAll()
  }
}
