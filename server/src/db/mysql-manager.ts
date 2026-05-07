import mysql from 'mysql2/promise'

interface QueryResult { columns: string[]; rows: any[][]; rowCount: number; affectedRows?: number; duration: number }
interface ColumnInfo { name: string; type: string; nullable: boolean; key: '' | 'PRI' | 'UNI' | 'MUL'; defaultValue: string | null; extra: string }
interface TableInfo { name: string; type: 'TABLE' | 'VIEW'; comment: string }
interface SchemaInfo { name: string }

interface DBConfig { host: string; port: number; username: string; password: string; database?: string }

export class MySQLManager {
  private pools = new Map<string, mysql.Pool>()

  async connect(id: string, config: DBConfig): Promise<boolean> {
    this.disconnect(id)
    try {
      const pool = mysql.createPool({
        host: config.host, port: config.port, user: config.username,
        password: config.password, database: config.database,
        waitForConnections: true, connectionLimit: 3, connectTimeout: 10000,
      })
      const conn = await pool.getConnection()
      conn.release()
      this.pools.set(id, pool)
      return true
    } catch { return false }
  }

  disconnect(id: string): void {
    const pool = this.pools.get(id)
    if (pool) { pool.end().catch(() => {}); this.pools.delete(id) }
  }

  private getPool(id: string): mysql.Pool {
    const pool = this.pools.get(id)
    if (!pool) throw new Error('MySQL connection not found')
    return pool
  }

  async getDatabases(id: string): Promise<SchemaInfo[]> {
    const pool = this.getPool(id)
    const [rows] = await pool.query<any>('SELECT SCHEMA_NAME AS name FROM INFORMATION_SCHEMA.SCHEMATA ORDER BY SCHEMA_NAME')
    return rows.map((r: any) => ({ name: r.name }))
  }

  async getTables(id: string, database: string): Promise<TableInfo[]> {
    const pool = this.getPool(id)
    const [rows] = await pool.query<any>(
      'SELECT TABLE_NAME AS name, TABLE_TYPE AS type, TABLE_COMMENT AS comment FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME', [database])
    return rows.map((r: any) => ({ name: r.name, type: r.type === 'VIEW' ? 'VIEW' : 'TABLE' as 'TABLE'|'VIEW', comment: r.comment || '' }))
  }

  async getColumns(id: string, database: string, table: string): Promise<ColumnInfo[]> {
    const pool = this.getPool(id)
    const [rows] = await pool.query<any>(
      `SELECT COLUMN_NAME AS name, COLUMN_TYPE AS type, IS_NULLABLE AS nullable,
              COLUMN_KEY AS col_key, COLUMN_DEFAULT AS defaultValue, EXTRA AS extra
       FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION`, [database, table])
    return rows.map((r: any) => ({ name: r.name, type: r.type, nullable: r.nullable === 'YES', key: r.col_key || '', defaultValue: r.defaultValue, extra: r.extra || '' }))
  }

  async query(id: string, sql: string, database?: string): Promise<QueryResult> {
    const pool = this.getPool(id)
    const start = Date.now()
    if (database) await pool.query(`USE \`${database}\``)
    const [result, fields] = await pool.query(sql)
    const duration = Date.now() - start
    if (Array.isArray(result)) {
      const rows = result as any[]
      let columns: string[] = []
      let rawKeys: string[] = []
      if (rows.length > 0) {
        rawKeys = Object.keys(rows[0])
        if (fields && fields.length === rawKeys.length) {
          // Use field metadata to build table-qualified column names
          columns = (fields as any[]).map((f) => {
            // If column has an alias (name differs from original), use alias only
            if (f.orgName && f.name !== f.orgName) return f.name
            // If it's a function result or expression (no table), use name as-is
            if (!f.orgName || !f.table) return f.name
            // Otherwise prefix with table name
            return `${f.table}.${f.name}`
          })
        } else {
          columns = rawKeys
        }
      }
      return { columns, rows: rows.map(r => rawKeys.map(c => r[c])), rowCount: rows.length, duration }
    }
    return { columns: [], rows: [], rowCount: 0, affectedRows: (result as any).affectedRows || 0, duration }
  }

  async getTableData(id: string, database: string, table: string, page: number, pageSize: number): Promise<{ columns: string[]; rows: any[][]; total: number }> {
    const pool = this.getPool(id)
    const offset = (page - 1) * pageSize
    const [countResult] = await pool.query<any>('SELECT COUNT(*) AS total FROM `' + database + '`.`' + table + '`')
    const total = countResult[0]?.total || 0
    const [rows] = await pool.query<any>('SELECT * FROM `' + database + '`.`' + table + '` LIMIT ? OFFSET ?', [pageSize, offset])
    const rowsData = rows as any[]
    let columns: string[] = []
    if (rowsData.length > 0) {
      columns = Object.keys(rowsData[0])
    } else {
      // Table is empty or no rows on this page — get column names from INFORMATION_SCHEMA
      try {
        const [colRows] = await pool.query<any>(
          'SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION',
          [database, table]
        )
        columns = (colRows as any[]).map((r: any) => r.COLUMN_NAME)
      } catch {}
    }
    return { columns, rows: rowsData.map(r => columns.map(c => r[c])), total }
  }

  destroyAll(): void {
    for (const [, pool] of this.pools) pool.end().catch(() => {})
    this.pools.clear()
  }
}
