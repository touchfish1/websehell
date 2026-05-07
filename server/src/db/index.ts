import initSqlJs, { Database as SqlJsDatabase } from 'sql.js'
import { drizzle } from 'drizzle-orm/sql-js'
import * as schema from './schema.js'
import path from 'path'
import fs from 'fs'

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data')

let _db: ReturnType<typeof drizzle> | null = null

export async function initDatabase() {
  fs.mkdirSync(DATA_DIR, { recursive: true })
  const dbPath = path.join(DATA_DIR, 'webshell.db')

  const SQL = await initSqlJs()
  let sqlDb: SqlJsDatabase

  if (fs.existsSync(dbPath)) {
    const buffer = fs.readFileSync(dbPath)
    sqlDb = new SQL.Database(buffer)
  } else {
    sqlDb = new SQL.Database()
  }

  sqlDb.exec('PRAGMA journal_mode = WAL')
  sqlDb.exec('PRAGMA foreign_keys = ON')

  sqlDb.run(`
    CREATE TABLE IF NOT EXISTS connections (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      host TEXT NOT NULL,
      port INTEGER DEFAULT 22,
      username TEXT NOT NULL,
      auth_type TEXT NOT NULL,
      key_id TEXT,
      password_encrypted TEXT,
      group_name TEXT DEFAULT 'Default',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `)

  sqlDb.run(`
    CREATE TABLE IF NOT EXISTS ssh_keys (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      private_key_encrypted TEXT NOT NULL,
      created_at TEXT NOT NULL
    )
  `)

  sqlDb.run(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `)

  // Periodic save to disk (every 5 seconds)
  let dirty = false
  setInterval(() => {
    if (!dirty) return
    const data = sqlDb.export()
    fs.writeFileSync(dbPath, Buffer.from(data))
    dirty = false
  }, 5000)

  // Mark dirty after write operations
  const origRun = sqlDb.run.bind(sqlDb)
  sqlDb.run = ((sql: string, params?: any) => {
    const result = origRun(sql, params)
    dirty = true
    return result
  }) as any

  const db = drizzle(sqlDb, { schema })
  _db = db
  return db
}

export function getDb() {
  if (!_db) throw new Error('Database not initialized')
  return _db
}

export type DB = ReturnType<typeof drizzle>
