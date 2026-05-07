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
      is_pinned INTEGER DEFAULT 0,
      sort_order INTEGER DEFAULT 0,
      group_color TEXT,
      group_icon TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `)

  // Migration: add columns for existing databases (safe to ignore if already present)
  try { sqlDb.run('ALTER TABLE connections ADD COLUMN is_pinned INTEGER DEFAULT 0') } catch {}
  try { sqlDb.run('ALTER TABLE connections ADD COLUMN sort_order INTEGER DEFAULT 0') } catch {}
  try { sqlDb.run('ALTER TABLE connections ADD COLUMN group_color TEXT') } catch {}
  try { sqlDb.run('ALTER TABLE connections ADD COLUMN group_icon TEXT') } catch {}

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

  // Create database_connections table
  sqlDb.run(`CREATE TABLE IF NOT EXISTS database_connections (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'mysql',
    host TEXT NOT NULL,
    port INTEGER NOT NULL DEFAULT 3306,
    username TEXT NOT NULL,
    password_encrypted TEXT,
    default_database TEXT,
    ssh_connection_id TEXT,
    group_name TEXT DEFAULT 'Default',
    sort_order INTEGER DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`)

  // Mark dirty after write operations (Drizzle uses sqlDb.prepare, not sqlDb.run)
  let dirty = false

  const origPrepare = sqlDb.prepare.bind(sqlDb)
  sqlDb.prepare = ((sql: string) => {
    const stmt = origPrepare(sql)
    const origRun = stmt.run.bind(stmt)
    stmt.run = (...args: any[]) => {
      dirty = true
      return origRun(...args)
    }
    return stmt
  }) as any

  const origExec = sqlDb.exec.bind(sqlDb)
  sqlDb.exec = ((sql: string) => {
    dirty = true
    return origExec(sql)
  }) as any

  const origRun = sqlDb.run.bind(sqlDb)
  sqlDb.run = ((sql: string, params?: any) => {
    dirty = true
    return origRun(sql, params)
  }) as any

  // Periodic save to disk (every 3 seconds)
  setInterval(() => {
    if (!dirty) return
    const data = sqlDb.export()
    fs.writeFileSync(dbPath, Buffer.from(data))
    dirty = false
  }, 3000)

  // Save on exit (SIGBREAK for Windows, SIGINT for Ctrl+C, SIGTERM for Unix)
  const saveOnExit = () => {
    try {
      if (dirty) {
        const data = sqlDb.export()
        fs.writeFileSync(dbPath, Buffer.from(data))
      }
    } catch {}
    process.exit(0)
  }
  process.on('SIGINT', saveOnExit)
  process.on('SIGTERM', saveOnExit)
  process.on('SIGBREAK', saveOnExit)

  const db = drizzle(sqlDb, { schema })
  _db = db
  return db
}

export function getDb() {
  if (!_db) throw new Error('Database not initialized')
  return _db
}

export type DB = ReturnType<typeof drizzle>
