import pg from 'pg'

interface QueryResult { columns: string[]; rows: any[][]; rowCount: number; affectedRows?: number; duration: number }
interface ColumnInfo { name: string; type: string; nullable: boolean; key: '' | 'PRI' | 'UNI' | 'MUL'; defaultValue: string | null; extra: string }
interface TableInfo { name: string; type: 'TABLE' | 'VIEW'; comment: string }
interface SchemaInfo { name: string }
interface PGConfig { host: string; port: number; username: string; password: string; database?: string }

export class PostgresManager {
  private pools = new Map<string, pg.Pool>()

  async connect(id: string, config: PGConfig): Promise<boolean> {
    this.disconnect(id)
    try {
      const pool = new pg.Pool({
        host: config.host, port: config.port, user: config.username,
        password: config.password, database: config.database || 'postgres',
        max: 3, connectionTimeoutMillis: 10000,
      })
      const client = await pool.connect()
      client.release()
      this.pools.set(id, pool)
      return true
    } catch { return false }
  }

  disconnect(id: string): void {
    const pool = this.pools.get(id)
    if (pool) { pool.end().catch(() => {}); this.pools.delete(id) }
  }

  private getPool(id: string): pg.Pool {
    const pool = this.pools.get(id)
    if (!pool) throw new Error('PostgreSQL connection not found')
    return pool
  }

  async getDatabases(id: string): Promise<SchemaInfo[]> {
    const pool = this.getPool(id)
    const res = await pool.query("SELECT schema_name AS name FROM information_schema.schemata WHERE schema_name NOT IN ('pg_catalog','information_schema') ORDER BY schema_name")
    return res.rows.map((r: any) => ({ name: r.name }))
  }

  async getTables(id: string, schema: string): Promise<TableInfo[]> {
    const pool = this.getPool(id)
    const res = await pool.query("SELECT table_name AS name, table_type AS type, '' AS comment FROM information_schema.tables WHERE table_schema = $1 ORDER BY table_name", [schema])
    return res.rows.map((r: any) => ({ name: r.name, type: r.type === 'VIEW' ? 'VIEW' : 'TABLE' as 'TABLE'|'VIEW', comment: r.comment || '' }))
  }

  async getColumns(id: string, schema: string, table: string): Promise<ColumnInfo[]> {
    const pool = this.getPool(id)
    const res = await pool.query(
      `SELECT column_name AS name, data_type AS type, is_nullable AS nullable,
              column_default AS "defaultValue",
              CASE WHEN pk.column_name IS NOT NULL THEN 'PRI' ELSE '' END AS key, '' AS extra
       FROM information_schema.columns c
       LEFT JOIN (SELECT ku.column_name FROM information_schema.table_constraints tc
                  JOIN information_schema.key_column_usage ku ON tc.constraint_name = ku.constraint_name
                  WHERE tc.constraint_type = 'PRIMARY KEY' AND tc.table_schema = $1 AND tc.table_name = $2) pk
         ON c.column_name = pk.column_name
       WHERE c.table_schema = $1 AND c.table_name = $2
       ORDER BY c.ordinal_position`, [schema, table])
    return res.rows.map((r: any) => ({ name: r.name, type: r.type, nullable: r.nullable === 'YES', key: r.key || '', defaultValue: r.defaultValue, extra: r.extra || '' }))
  }

  async query(id: string, sql: string, database?: string): Promise<QueryResult> {
    const pool = this.getPool(id)
    const start = Date.now()
    if (database) await pool.query(`SET search_path TO "${database}"`)
    const result = await pool.query(sql)
    const duration = Date.now() - start
    if (result.rows.length > 0) {
      const columns = Object.keys(result.rows[0])
      return { columns, rows: result.rows.map(r => columns.map(c => r[c])), rowCount: result.rows.length, duration }
    }
    return { columns: [], rows: [], rowCount: 0, affectedRows: result.rowCount || 0, duration }
  }

  async getTableData(id: string, schema: string, table: string, page: number, pageSize: number): Promise<{ columns: string[]; rows: any[][]; total: number }> {
    const pool = this.getPool(id)
    const offset = (page - 1) * pageSize
    const countRes = await pool.query(`SELECT COUNT(*) AS total FROM "${schema}"."${table}"`)
    const total = parseInt(countRes.rows[0]?.total || '0')
    const res = await pool.query(`SELECT * FROM "${schema}"."${table}" LIMIT $1 OFFSET $2`, [pageSize, offset])
    let columns: string[] = []
    if (res.rows.length > 0) {
      columns = Object.keys(res.rows[0])
    } else {
      // Table is empty — get column names from information_schema
      try {
        const colRes = await pool.query(
          'SELECT column_name FROM information_schema.columns WHERE table_schema = $1 AND table_name = $2 ORDER BY ordinal_position',
          [schema, table]
        )
        columns = colRes.rows.map((r: any) => r.column_name)
      } catch {}
    }
    return { columns, rows: res.rows.map(r => columns.map(c => r[c])), total }
  }

  destroyAll(): void {
    for (const [, pool] of this.pools) pool.end().catch(() => {})
    this.pools.clear()
  }
}
