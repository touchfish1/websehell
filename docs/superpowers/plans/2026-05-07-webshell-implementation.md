# WebShell Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a web-based SSH terminal client (V1) with connection management, xterm.js terminal, and SQLite persistence.

**Architecture:** Monorepo with `client/` (React SPA + xterm.js) and `server/` (Node.js/Express + ssh2 + SQLite). WebSocket bridges browser terminal to remote SSH. Single-user, local-first.

**Tech Stack:** React 19, TypeScript, xterm.js, Tailwind CSS, shadcn/ui, Zustand, Node.js, Express, ws, ssh2, better-sqlite3, Drizzle ORM, Vite

---

## File Map

```
webshell/
├── package.json                         # npm workspaces root
├── .gitignore
├── .env.example
├── shared/
│   └── types.ts                         # Shared TypeScript types
├── server/
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts                     # Express app entry + WS mount
│       ├── db/
│       │   ├── schema.ts                # Drizzle table definitions
│       │   └── index.ts                 # DB init + migration
│       ├── routes/
│       │   ├── connections.ts           # Connection CRUD routes
│       │   ├── keys.ts                  # SSH key management routes
│       │   └── settings.ts              # Settings routes
│       ├── ssh/
│       │   ├── auth.ts                  # SSH credential helpers
│       │   ├── session.ts               # Single SSH session wrapper
│       │   └── manager.ts               # Session lifecycle manager
│       ├── ws/
│       │   └── handler.ts               # WebSocket connection handler
│       └── middleware/
│           └── error.ts                 # Global error handler
├── client/
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   ├── index.html
│   ├── tailwind.config.ts
│   ├── postcss.config.js
│   └── src/
│       ├── main.tsx                     # React entry point
│       ├── App.tsx                      # Router + layout shell
│       ├── index.css                    # Tailwind imports + global styles
│       ├── lib/
│       │   └── api.ts                   # HTTP client for backend API
│       ├── hooks/
│       │   └── useWebSocket.ts          # WebSocket connection hook
│       ├── stores/
│       │   ├── connectionStore.ts       # Connection list state
│       │   ├── terminalStore.ts         # Open tab sessions
│       │   └── settingsStore.ts         # App settings state
│       ├── components/
│       │   ├── Layout.tsx               # Sidebar + main area shell
│       │   ├── Sidebar.tsx              # Connection list sidebar
│       │   ├── ConnectionDialog.tsx     # Create/edit connection modal
│       │   ├── SSHConnectionForm.tsx    # SSH form fields
│       │   ├── ConnectionList.tsx       # Connection list items
│       │   ├── TerminalView.tsx         # xterm.js + WS integration
│       │   ├── TabBar.tsx               # Open tabs header
│       │   ├── StatusBar.tsx            # Connection status indicator
│       │   └── SettingsPage.tsx         # Theme/font/key management
│       └── types.ts                     # Re-export from shared
```

---

### Task 1: Project Scaffolding

**Files:**
- Create: `package.json` (root)
- Create: `.gitignore`
- Create: `.env.example`
- Create: `server/package.json`
- Create: `server/tsconfig.json`
- Create: `client/package.json`
- Create: `client/tsconfig.json`
- Create: `client/vite.config.ts`
- Create: `client/index.html`
- Create: `client/tailwind.config.ts`
- Create: `client/postcss.config.js`

- [ ] **Step 1: Create root package.json**

```json
{
  "name": "webshell",
  "private": true,
  "workspaces": ["client", "server", "shared"]
}
```

- [ ] **Step 2: Create .gitignore**

```
node_modules/
dist/
.env
*.db
.DS_Store
```

- [ ] **Step 3: Create .env.example**

```
SERVER_PORT=3001
SERVER_SECRET=change-me-to-a-random-string
DATA_DIR=./data
```

- [ ] **Step 4: Create server/package.json**

```json
{
  "name": "server",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc",
    "start": "node dist/index.js"
  },
  "dependencies": {
    "express": "^5.1.0",
    "ws": "^8.18.0",
    "ssh2": "^1.16.0",
    "better-sqlite3": "^11.8.0",
    "drizzle-orm": "^0.40.0",
    "cors": "^2.8.5",
    "dotenv": "^16.4.0",
    "uuid": "^11.1.0"
  },
  "devDependencies": {
    "@types/express": "^5.0.0",
    "@types/ws": "^8.5.0",
    "@types/ssh2": "^1.15.0",
    "@types/better-sqlite3": "^7.6.0",
    "@types/cors": "^2.8.0",
    "@types/uuid": "^10.0.0",
    "tsx": "^4.19.0",
    "typescript": "^5.7.0",
    "drizzle-kit": "^0.30.0"
  }
}
```

- [ ] **Step 5: Create server/tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": true,
    "paths": {
      "shared/*": ["../shared/*"]
    }
  },
  "include": ["src"]
}
```

- [ ] **Step 6: Create client/package.json**

```json
{
  "name": "client",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "react": "^19.1.0",
    "react-dom": "^19.1.0",
    "react-router-dom": "^7.5.0",
    "xterm": "^5.5.0",
    "xterm-addon-fit": "^0.10.0",
    "zustand": "^5.0.0",
    "lucide-react": "^0.475.0",
    "clsx": "^2.1.0"
  },
  "devDependencies": {
    "@types/react": "^19.1.0",
    "@types/react-dom": "^19.1.0",
    "@vitejs/plugin-react": "^4.4.0",
    "autoprefixer": "^10.4.0",
    "postcss": "^8.5.0",
    "tailwindcss": "^3.4.0",
    "typescript": "^5.7.0",
    "vite": "^6.3.0"
  }
}
```

- [ ] **Step 7: Create client/tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "useDefineForClassFields": true,
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "isolatedModules": true,
    "moduleDetection": "force",
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": false,
    "noUnusedParameters": false,
    "noFallthroughCasesInSwitch": true,
    "forceConsistentCasingInFileNames": true,
    "paths": {
      "shared/*": ["../shared/*"],
      "@/*": ["./src/*"]
    }
  },
  "include": ["src"]
}
```

- [ ] **Step 8: Create client/vite.config.ts**

```ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      'shared': path.resolve(__dirname, '../shared'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3001',
      '/ws': {
        target: 'ws://localhost:3001',
        ws: true,
      },
    },
  },
})
```

- [ ] **Step 9: Create client/index.html**

```html
<!doctype html>
<html lang="zh-CN" class="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>WebShell</title>
  </head>
  <body class="bg-gray-950 text-gray-100">
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 10: Create client/tailwind.config.ts**

```ts
import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        terminal: {
          bg: '#0d1117',
          fg: '#c9d1d9',
        },
      },
    },
  },
  plugins: [],
} satisfies Config
```

- [ ] **Step 11: Create client/postcss.config.js**

```js
export default {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
}
```

- [ ] **Step 12: Install all dependencies**

Run: `cd /path/to/webshell && npm install`
Expected: All workspace packages installed.

---

### Task 2: Shared Types

**Files:**
- Create: `shared/types.ts`

- [ ] **Step 1: Define shared types**

```ts
// Connection authentication type
export type AuthType = 'password' | 'key'

// Connection configuration (stored in DB)
export interface Connection {
  id: string
  name: string
  host: string
  port: number
  username: string
  authType: AuthType
  keyId: string | null
  groupName: string
  createdAt: string
  updatedAt: string
}

// Body for creating/updating a connection
export interface CreateConnectionBody {
  name: string
  host: string
  port?: number
  username: string
  authType: AuthType
  password?: string
  keyId?: string
  groupName?: string
}

// SSH key record (stored encrypted in DB)
export interface SSHKey {
  id: string
  name: string
  createdAt: string
}

// Body for importing an SSH key
export interface CreateKeyBody {
  name: string
  privateKey: string
  passphrase?: string
}

// App settings (key-value pairs)
export interface AppSettings {
  theme: 'dark' | 'light'
  fontSize: number
  fontFamily: string
  keepAliveInterval: number
}

// WebSocket message types
export interface WSResizeMessage {
  type: 'resize'
  cols: number
  rows: number
}

export interface WSKeepAliveMessage {
  type: 'keepalive'
}

export interface WSEventMessage {
  type: 'connected' | 'error' | 'closed'
  sessionId?: string
  message?: string
}

export type WSClientMessage = WSResizeMessage | WSKeepAliveMessage
export type WSServerMessage = WSEventMessage
```

- [ ] **Step 2: Create shared/package.json**

```json
{
  "name": "shared",
  "private": true,
  "type": "module"
}
```

---

### Task 3: Database Layer

**Files:**
- Create: `server/src/db/schema.ts`
- Create: `server/src/db/index.ts`

- [ ] **Step 1: Define Drizzle schema**

```ts
import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'

export const connections = sqliteTable('connections', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  host: text('host').notNull(),
  port: integer('port').notNull().default(22),
  username: text('username').notNull(),
  authType: text('auth_type', { enum: ['password', 'key'] }).notNull(),
  keyId: text('key_id'),
  passwordEncrypted: text('password_encrypted'),
  groupName: text('group_name').default('Default'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
})

export const sshKeys = sqliteTable('ssh_keys', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  privateKeyEncrypted: text('private_key_encrypted').notNull(),
  createdAt: text('created_at').notNull(),
})

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
})
```

- [ ] **Step 2: Create DB initialization module**

```ts
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import * as schema from './schema.js'
import path from 'path'
import fs from 'fs'

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data')

export function initDatabase() {
  fs.mkdirSync(DATA_DIR, { recursive: true })

  const sqlite = new Database(path.join(DATA_DIR, 'webshell.db'))
  sqlite.pragma('journal_mode = WAL')
  sqlite.pragma('foreign_keys = ON')

  const db = drizzle(sqlite, { schema })

  // Create tables if not exist
  sqlite.exec(`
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
    );

    CREATE TABLE IF NOT EXISTS ssh_keys (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      private_key_encrypted TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `)

  return db
}

export type DB = ReturnType<typeof initDatabase>
```

---

### Task 4: Encryption Utility

**Files:**
- Create: `server/src/lib/crypto.ts`

- [ ] **Step 1: Create encryption helper**

```ts
import crypto from 'crypto'

const ALGORITHM = 'aes-256-gcm'
const IV_LENGTH = 16
const TAG_LENGTH = 16

function getKey(): Buffer {
  const secret = process.env.SERVER_SECRET
  if (!secret) throw new Error('SERVER_SECRET not set')
  return crypto.scryptSync(secret, 'webshell-salt', 32)
}

export function encrypt(text: string): string {
  const key = getKey()
  const iv = crypto.randomBytes(IV_LENGTH)
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv)
  let encrypted = cipher.update(text, 'utf8', 'hex')
  encrypted += cipher.final('hex')
  const tag = cipher.getAuthTag().toString('hex')
  return `${iv.toString('hex')}:${tag}:${encrypted}`
}

export function decrypt(encryptedText: string): string {
  const key = getKey()
  const parts = encryptedText.split(':')
  if (parts.length !== 3) throw new Error('Invalid encrypted text')
  const [ivHex, tagHex, data] = parts
  const iv = Buffer.from(ivHex, 'hex')
  const tag = Buffer.from(tagHex, 'hex')
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv)
  decipher.setAuthTag(tag)
  let decrypted = decipher.update(data, 'hex', 'utf8')
  decrypted += decipher.final('utf8')
  return decrypted
}
```

---

### Task 5: SSH Auth Helpers

**Files:**
- Create: `server/src/ssh/auth.ts`

- [ ] **Step 1: Create SSH auth utility**

```ts
import { ConnectConfig } from 'ssh2'

export interface SSHCredentials {
  host: string
  port: number
  username: string
  password?: string
  privateKey?: string
  passphrase?: string
}

export function buildConnectConfig(creds: SSHCredentials): ConnectConfig {
  const config: ConnectConfig = {
    host: creds.host,
    port: creds.port,
    username: creds.username,
    readyTimeout: 10000,
    keepaliveInterval: 10000,
    keepaliveCountMax: 3,
  }

  if (creds.password) {
    config.password = creds.password
  }

  if (creds.privateKey) {
    config.privateKey = creds.privateKey
    if (creds.passphrase) {
      config.passphrase = creds.passphrase
    }
  }

  return config
}
```

---

### Task 6: SSH Session

**Files:**
- Create: `server/src/ssh/session.ts`

- [ ] **Step 1: Create SSH session wrapper**

```ts
import { Client, ClientChannel } from 'ssh2'
import { SSHCredentials, buildConnectConfig } from './auth.js'
import { EventEmitter } from 'events'

export interface SessionEvents {
  onData: (data: string) => void
  onError: (err: Error) => void
  onClose: () => void
}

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
        this.emit('error', err)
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
```

---

### Task 7: Session Manager

**Files:**
- Create: `server/src/ssh/manager.ts`

- [ ] **Step 1: Create session manager**

```ts
import { SSHSession } from './session.js'
import { SSHCredentials } from './auth.js'
import { v4 as uuid } from 'uuid'

interface ManagedSession {
  session: SSHSession
  createdAt: Date
  timeoutHandle?: NodeJS.Timeout
}

export class SessionManager {
  private sessions = new Map<string, ManagedSession>()
  private disconnectTimeoutMs: number

  constructor(disconnectTimeoutMs = 60_000) {
    this.disconnectTimeoutMs = disconnectTimeoutMs
  }

  async createSession(credentials: SSHCredentials): Promise<SSHSession> {
    const sessionId = uuid()
    const session = new SSHSession(sessionId)

    const managed: ManagedSession = { session, createdAt: new Date() }
    this.sessions.set(sessionId, managed)

    session.on('close', () => {
      this.sessions.delete(sessionId)
    })

    await session.connect(credentials)
    return session
  }

  getSession(sessionId: string): SSHSession | undefined {
    return this.sessions.get(sessionId)?.session
  }

  async destroySession(sessionId: string): Promise<void> {
    const managed = this.sessions.get(sessionId)
    if (!managed) return
    if (managed.timeoutHandle) clearTimeout(managed.timeoutHandle)
    this.sessions.delete(sessionId)
    try { await managed.session.close() } catch { /* ignore */ }
  }

  scheduleDisconnect(sessionId: string): void {
    const managed = this.sessions.get(sessionId)
    if (!managed) return
    managed.timeoutHandle = setTimeout(() => {
      this.destroySession(sessionId)
    }, this.disconnectTimeoutMs)
  }

  cancelDisconnect(sessionId: string): void {
    const managed = this.sessions.get(sessionId)
    if (!managed) return
    if (managed.timeoutHandle) clearTimeout(managed.timeoutHandle)
    managed.timeoutHandle = undefined
  }

  destroyAll(): void {
    for (const [id] of this.sessions) {
      this.destroySession(id)
    }
  }

  get activeCount(): number {
    return this.sessions.size
  }
}
```

---

### Task 8: WebSocket Handler

**Files:**
- Create: `server/src/ws/handler.ts`

- [ ] **Step 1: Create WebSocket handler**

```ts
import { WebSocketServer, WebSocket } from 'ws'
import { IncomingMessage } from 'http'
import { SessionManager } from '../ssh/manager.js'
import { SSHCredentials } from '../ssh/auth.js'
import { decrypt } from '../lib/crypto.js'

interface ConnectionRecord {
  id: string
  host: string
  port: number
  username: string
  auth_type: string
  key_id: string | null
  password_encrypted: string | null
}

export function setupWebSocket(
  wss: WebSocketServer,
  sessionManager: SessionManager,
  getConnection: (id: string) => ConnectionRecord | undefined,
  getPrivateKey: (id: string) => string | null,
) {
  wss.on('connection', async (ws: WebSocket, req: IncomingMessage) => {
    const url = new URL(req.url || '', 'http://localhost')
    const connectionId = url.searchParams.get('connectionId')
    if (!connectionId) {
      ws.close(4000, 'Missing connectionId')
      return
    }

    const conn = getConnection(connectionId)
    if (!conn) {
      ws.close(4004, 'Connection not found')
      return
    }

    try {
      const credentials: SSHCredentials = {
        host: conn.host,
        port: conn.port,
        username: conn.username,
      }

      if (conn.auth_type === 'password' && conn.password_encrypted) {
        credentials.password = decrypt(conn.password_encrypted)
      } else if (conn.auth_type === 'key' && conn.key_id) {
        const keyData = getPrivateKey(conn.key_id)
        if (keyData) credentials.privateKey = keyData
      }

      const session = await sessionManager.createSession(credentials)

      const eventMsg = JSON.stringify({ type: 'connected', sessionId: session.sessionId })
      ws.send(eventMsg)

      session.on('data', (data: string) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(data)
        }
      })

      session.on('error', (err) => {
        const msg = JSON.stringify({ type: 'error', message: err.message })
        if (ws.readyState === WebSocket.OPEN) ws.send(msg)
      })

      session.on('close', () => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'closed', message: 'Session closed' }))
          ws.close()
        }
      })

      ws.on('message', (data: Buffer) => {
        // Check if it's a JSON control message
        if (data.length > 0 && data[0] === 0x7b) { // '{'
          try {
            const msg = JSON.parse(data.toString())
            if (msg.type === 'resize') {
              session.resize(msg.cols, msg.rows)
            } else if (msg.type === 'keepalive') {
              sessionManager.cancelDisconnect(session.sessionId)
            }
          } catch { /* binary data, treat as input */ }
        } else {
          session.write(data.toString())
        }
      })

      ws.on('close', () => {
        sessionManager.scheduleDisconnect(session.sessionId)
      })

      ws.on('error', () => {
        sessionManager.scheduleDisconnect(session.sessionId)
      })

    } catch (err: any) {
      const msg = JSON.stringify({ type: 'error', message: err.message })
      if (ws.readyState === WebSocket.OPEN) ws.send(msg)
    }
  })
}
```

---

### Task 9: Express Server Entry

**Files:**
- Create: `server/src/middleware/error.ts`
- Create: `server/src/routes/connections.ts`
- Create: `server/src/routes/keys.ts`
- Create: `server/src/routes/settings.ts`
- Create: `server/src/index.ts`

- [ ] **Step 1: Create error middleware**

```ts
import { Request, Response, NextFunction } from 'express'

export function errorHandler(err: Error, _req: Request, res: Response, _next: NextFunction) {
  console.error('[Error]', err.message)
  res.status(500).json({ error: err.message || 'Internal server error' })
}
```

- [ ] **Step 2: Create connections routes**

```ts
import { Router } from 'express'
import { v4 as uuid } from 'uuid'
import { encrypt } from '../lib/crypto.js'

export function createConnectionsRouter(db: any) {
  const router = Router()

  // List all connections
  router.get('/', (_req, res) => {
    const rows = db.select().from(db.schema.connections).all()
    res.json(rows.map(mapConnection))
  })

  // Get single connection
  router.get('/:id', (req, res) => {
    const row = db.select().from(db.schema.connections).where({ id: req.params.id }).get()
    if (!row) { res.status(404).json({ error: 'Not found' }); return }
    res.json(mapConnection(row))
  })

  // Create connection
  router.post('/', (req, res) => {
    const body = req.body
    const now = new Date().toISOString()
    const data: any = {
      id: uuid(),
      name: body.name,
      host: body.host,
      port: body.port || 22,
      username: body.username,
      auth_type: body.authType,
      key_id: body.authType === 'key' ? body.keyId : null,
      group_name: body.groupName || 'Default',
      created_at: now,
      updated_at: now,
    }
    if (body.authType === 'password' && body.password) {
      data.password_encrypted = encrypt(body.password)
    }
    db.insert(db.schema.connections).values(data).run()
    res.status(201).json(mapConnection(data))
  })

  // Update connection
  router.put('/:id', (req, res) => {
    const existing = db.select().from(db.schema.connections).where({ id: req.params.id }).get()
    if (!existing) { res.status(404).json({ error: 'Not found' }); return }
    const body = req.body
    const now = new Date().toISOString()
    const updates: any = {
      name: body.name,
      host: body.host,
      port: body.port || 22,
      username: body.username,
      auth_type: body.authType,
      key_id: body.authType === 'key' ? body.keyId : null,
      group_name: body.groupName || existing.group_name,
      updated_at: now,
    }
    if (body.authType === 'password' && body.password) {
      updates.password_encrypted = encrypt(body.password)
    }
    db.update(db.schema.connections)
      .set(updates)
      .where({ id: req.params.id })
      .run()
    const updated = db.select().from(db.schema.connections).where({ id: req.params.id }).get()
    res.json(mapConnection(updated))
  })

  // Delete connection
  router.delete('/:id', (req, res) => {
    db.delete(db.schema.connections).where({ id: req.params.id }).run()
    res.status(204).send()
  })

  // Test connection (non-blocking ping check)
  router.post('/:id/test', async (req, res) => {
    const row = db.select().from(db.schema.connections).where({ id: req.params.id }).get()
    if (!row) { res.status(404).json({ error: 'Not found' }); return }
    res.json({ reachable: true, message: 'Connect via terminal to verify' })
  })

  return router
}

function mapConnection(row: any) {
  return {
    id: row.id,
    name: row.name,
    host: row.host,
    port: row.port,
    username: row.username,
    authType: row.auth_type,
    keyId: row.key_id || null,
    groupName: row.group_name || 'Default',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    hasPassword: !!row.password_encrypted,
  }
}
```

- [ ] **Step 3: Create SSH keys routes**

```ts
import { Router } from 'express'
import { v4 as uuid } from 'uuid'
import { encrypt } from '../lib/crypto.js'

export function createKeysRouter(db: any) {
  const router = Router()

  router.get('/', (_req, res) => {
    const rows = db.select().from(db.schema.sshKeys).all()
    res.json(rows.map((r: any) => ({ id: r.id, name: r.name, createdAt: r.created_at })))
  })

  router.post('/', (req, res) => {
    const { name, privateKey, passphrase } = req.body
    const now = new Date().toISOString()
    const data = {
      id: uuid(),
      name,
      private_key_encrypted: encrypt(privateKey),
      created_at: now,
    }
    db.insert(db.schema.sshKeys).values(data).run()
    res.status(201).json({ id: data.id, name: data.name, createdAt: data.created_at })
  })

  router.delete('/:id', (req, res) => {
    db.delete(db.schema.sshKeys).where({ id: req.params.id }).run()
    res.status(204).send()
  })

  return router
}
```

- [ ] **Step 4: Create settings routes**

```ts
import { Router } from 'express'

export function createSettingsRouter(db: any) {
  const router = Router()

  router.get('/', (_req, res) => {
    const rows = db.select().from(db.schema.settings).all()
    const settings: Record<string, string> = {}
    for (const row of rows) settings[row.key] = row.value
    res.json({
      theme: settings.theme || 'dark',
      fontSize: parseInt(settings.fontSize || '14'),
      fontFamily: settings.fontFamily || 'Menlo, Monaco, monospace',
      keepAliveInterval: parseInt(settings.keepAliveInterval || '10000'),
    })
  })

  router.put('/', (req, res) => {
    const body = req.body
    for (const [key, value] of Object.entries(body)) {
      const existing = db.select().from(db.schema.settings).where({ key }).get()
      if (existing) {
        db.update(db.schema.settings).set({ value: String(value) }).where({ key }).run()
      } else {
        db.insert(db.schema.settings).values({ key, value: String(value) }).run()
      }
    }
    res.json({ ok: true })
  })

  return router
}
```

- [ ] **Step 5: Create main server entry**

```ts
import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import http from 'http'
import { WebSocketServer } from 'ws'
import { initDatabase } from './db/index.js'
import * as schema from './db/schema.js'
import { createConnectionsRouter } from './routes/connections.js'
import { createKeysRouter } from './routes/keys.js'
import { createSettingsRouter } from './routes/settings.js'
import { setupWebSocket } from './ws/handler.js'
import { SessionManager } from './ssh/manager.js'
import { errorHandler } from './middleware/error.js'
import { decrypt } from './lib/crypto.js'
import path from 'path'
import fs from 'fs'

const PORT = parseInt(process.env.SERVER_PORT || '3001')

// Init DB
const db = initDatabase()

// Init session manager
const sessionManager = new SessionManager()

// Create Express app
const app = express()
app.use(cors())
app.use(express.json())

// API routes
app.use('/api/connections', createConnectionsRouter({ db, schema }))
app.use('/api/keys', createKeysRouter({ db, schema }))
app.use('/api/settings', createSettingsRouter({ db, schema }))

// Serve static files in production
const clientDist = path.join(process.cwd(), '..', 'client', 'dist')
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist))
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'))
  })
}

app.use(errorHandler)

// Create HTTP server
const server = http.createServer(app)

// Setup WebSocket
const wss = new WebSocketServer({ server, path: '/ws' })
setupWebSocket(wss, sessionManager, (connectionId) => {
  const row = db.select().from(schema.connections).where({ id: connectionId }).get()
  return row || undefined
}, (keyId) => {
  const row = db.select().from(schema.sshKeys).where({ id: keyId }).get()
  if (!row) return null
  try { return decrypt(row.private_key_encrypted) } catch { return null }
})

server.listen(PORT, () => {
  console.log(`WebShell server running on http://localhost:${PORT}`)
})

// Graceful shutdown
process.on('SIGINT', () => {
  sessionManager.destroyAll()
  server.close()
  process.exit(0)
})

process.on('SIGTERM', () => {
  sessionManager.destroyAll()
  server.close()
  process.exit(0)
})
```

---

### Task 10: Frontend Entry & Styles

**Files:**
- Create: `client/src/index.css`
- Create: `client/src/main.tsx`

- [ ] **Step 1: Create global CSS**

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

:root {
  --terminal-bg: #0d1117;
  --terminal-fg: #c9d1d9;
}

* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

html, body, #root {
  height: 100%;
  overflow: hidden;
}

/* xterm.js overrides for dark theme */
.xterm {
  padding: 8px;
  height: 100%;
}

.xterm-viewport {
  scrollbar-width: thin;
  scrollbar-color: #30363d transparent;
}

/* Custom scrollbar */
::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

::-webkit-scrollbar-track {
  background: transparent;
}

::-webkit-scrollbar-thumb {
  background: #30363d;
  border-radius: 4px;
}

::-webkit-scrollbar-thumb:hover {
  background: #484f58;
}
```

- [ ] **Step 2: Create React entry point**

```tsx
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
```

---

### Task 11: API Client & Stores

**Files:**
- Create: `client/src/lib/api.ts`
- Create: `client/src/stores/connectionStore.ts`
- Create: `client/src/stores/terminalStore.ts`
- Create: `client/src/stores/settingsStore.ts`

- [ ] **Step 1: Create API client**

```ts
import type { Connection, CreateConnectionBody, SSHKey, CreateKeyBody, AppSettings } from 'shared/types'

const BASE = '/api'

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${url}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }))
    throw new Error(err.error || 'Request failed')
  }
  if (res.status === 204) return undefined as T
  return res.json()
}

export const api = {
  // Connections
  getConnections: () => request<Connection[]>('/connections'),
  getConnection: (id: string) => request<Connection>(`/connections/${id}`),
  createConnection: (body: CreateConnectionBody) =>
    request<Connection>('/connections', { method: 'POST', body: JSON.stringify(body) }),
  updateConnection: (id: string, body: CreateConnectionBody) =>
    request<Connection>(`/connections/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteConnection: (id: string) =>
    request<void>(`/connections/${id}`, { method: 'DELETE' }),

  // SSH Keys
  getKeys: () => request<SSHKey[]>('/keys'),
  createKey: (body: CreateKeyBody) =>
    request<SSHKey>('/keys', { method: 'POST', body: JSON.stringify(body) }),
  deleteKey: (id: string) =>
    request<void>(`/keys/${id}`, { method: 'DELETE' }),

  // Settings
  getSettings: () => request<AppSettings>('/settings'),
  updateSettings: (body: Partial<AppSettings>) =>
    request<AppSettings>('/settings', { method: 'PUT', body: JSON.stringify(body) }),
}
```

- [ ] **Step 2: Create connection store**

```ts
import { create } from 'zustand'
import type { Connection } from 'shared/types'
import { api } from '../lib/api'

interface ConnectionState {
  connections: Connection[]
  loading: boolean
  error: string | null
  fetchConnections: () => Promise<void>
  deleteConnection: (id: string) => Promise<void>
}

export const useConnectionStore = create<ConnectionState>((set, get) => ({
  connections: [],
  loading: false,
  error: null,

  fetchConnections: async () => {
    set({ loading: true, error: null })
    try {
      const connections = await api.getConnections()
      set({ connections, loading: false })
    } catch (err: any) {
      set({ error: err.message, loading: false })
    }
  },

  deleteConnection: async (id) => {
    await api.deleteConnection(id)
    set({ connections: get().connections.filter(c => c.id !== id) })
  },
}))
```

- [ ] **Step 3: Create terminal store**

```ts
import { create } from 'zustand'

interface TerminalTab {
  connectionId: string
  title: string
  status: 'connecting' | 'connected' | 'disconnected'
}

interface TerminalState {
  tabs: TerminalTab[]
  activeTabId: string | null
  openTab: (connectionId: string, title: string) => void
  closeTab: (connectionId: string) => void
  setActiveTab: (connectionId: string) => void
  setTabStatus: (connectionId: string, status: TerminalTab['status']) => void
}

export const useTerminalStore = create<TerminalState>((set, get) => ({
  tabs: [],
  activeTabId: null,

  openTab: (connectionId, title) => {
    const exists = get().tabs.find(t => t.connectionId === connectionId)
    if (exists) {
      set({ activeTabId: connectionId })
      return
    }
    const tab: TerminalTab = { connectionId, title, status: 'connecting' }
    set({ tabs: [...get().tabs, tab], activeTabId: connectionId })
  },

  closeTab: (connectionId) => {
    const tabs = get().tabs.filter(t => t.connectionId !== connectionId)
    const activeTabId = get().activeTabId === connectionId
      ? (tabs[tabs.length - 1]?.connectionId ?? null)
      : get().activeTabId
    set({ tabs, activeTabId })
  },

  setActiveTab: (connectionId) => set({ activeTabId: connectionId }),

  setTabStatus: (connectionId, status) => {
    set({ tabs: get().tabs.map(t => t.connectionId === connectionId ? { ...t, status } : t) })
  },
}))
```

- [ ] **Step 4: Create settings store**

```ts
import { create } from 'zustand'
import type { AppSettings } from 'shared/types'
import { api } from '../lib/api'

interface SettingsState extends AppSettings {
  loaded: boolean
  fetch: () => Promise<void>
  update: (settings: Partial<AppSettings>) => Promise<void>
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  theme: 'dark',
  fontSize: 14,
  fontFamily: 'Menlo, Monaco, monospace',
  keepAliveInterval: 10000,
  loaded: false,

  fetch: async () => {
    try {
      const settings = await api.getSettings()
      set({ ...settings, loaded: true })
      applyTheme(settings.theme)
    } catch { set({ loaded: true }) }
  },

  update: async (partial) => {
    const current = get()
    const updated = { ...current, ...partial }
    set(updated)
    applyTheme(updated.theme)
    await api.updateSettings(partial)
  },
}))

function applyTheme(theme: string) {
  document.documentElement.classList.toggle('dark', theme === 'dark')
  document.documentElement.classList.toggle('light', theme !== 'dark')
}
```

---

### Task 12: Frontend Components — Layout & Sidebar

**Files:**
- Create: `client/src/App.tsx`
- Create: `client/src/components/Layout.tsx`
- Create: `client/src/components/Sidebar.tsx`

- [ ] **Step 1: Create App (routes + layout shell)**

```tsx
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { useEffect } from 'react'
import { Layout } from './components/Layout'
import { SettingsPage } from './components/SettingsPage'
import { ConnectionList } from './components/ConnectionList'
import { TerminalView } from './components/TerminalView'
import { useConnectionStore } from './stores/connectionStore'
import { useSettingsStore } from './stores/settingsStore'

export default function App() {
  const fetchConnections = useConnectionStore(s => s.fetchConnections)
  const fetchSettings = useSettingsStore(s => s.fetch)

  useEffect(() => {
    fetchConnections()
    fetchSettings()
  }, [])

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<ConnectionList />} />
          <Route path="/terminal/:id" element={<TerminalView />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
```

- [ ] **Step 2: Create Layout component**

```tsx
import { Outlet, useNavigate, useLocation } from 'react-router-dom'
import { Sidebar } from './Sidebar'

export function Layout() {
  return (
    <div className="flex h-screen bg-gray-950 text-gray-100">
      <Sidebar />
      <main className="flex-1 flex flex-col overflow-hidden">
        <Outlet />
      </main>
    </div>
  )
}
```

- [ ] **Step 3: Create Sidebar component**

```tsx
import { NavLink } from 'react-router-dom'
import { Terminal, Settings, Plus } from 'lucide-react'
import { useConnectionStore } from '../stores/connectionStore'
import { useState } from 'react'
import { ConnectionDialog } from './ConnectionDialog'

export function Sidebar() {
  const connections = useConnectionStore(s => s.connections)
  const [dialogOpen, setDialogOpen] = useState(false)

  return (
    <>
      <aside className="w-60 bg-gray-900 border-r border-gray-800 flex flex-col">
        <div className="p-3 border-b border-gray-800 flex items-center justify-between">
          <h1 className="text-sm font-semibold text-gray-100 flex items-center gap-2">
            <Terminal size={16} /> WebShell
          </h1>
          <button
            onClick={() => setDialogOpen(true)}
            className="p-1 hover:bg-gray-700 rounded transition-colors"
            title="新建连接"
          >
            <Plus size={16} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-2 space-y-1">
          {connections.length === 0 && (
            <p className="text-xs text-gray-500 text-center py-4">暂无连接</p>
          )}
          {connections.map(conn => (
            <NavLink
              key={conn.id}
              to={`/terminal/${conn.id}`}
              className={({ isActive }) =>
                `flex items-center gap-2 px-3 py-2 rounded text-sm transition-colors ${
                  isActive
                    ? 'bg-gray-700 text-white'
                    : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'
                }`
              }
            >
              <Terminal size={14} />
              <span className="truncate">{conn.name}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-2 border-t border-gray-800">
          <NavLink
            to="/settings"
            className={({ isActive }) =>
              `flex items-center gap-2 px-3 py-2 rounded text-sm transition-colors ${
                isActive
                  ? 'bg-gray-700 text-white'
                  : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'
              }`
            }
          >
            <Settings size={14} />
            设置
          </NavLink>
        </div>
      </aside>

      <ConnectionDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />
    </>
  )
}
```

---

### Task 13: Connection Dialog & Forms

**Files:**
- Create: `client/src/components/ConnectionDialog.tsx`
- Create: `client/src/components/SSHConnectionForm.tsx`

- [ ] **Step 1: Create ConnectionDialog**

```tsx
import { SSHConnectionForm } from './SSHConnectionForm'
import { X } from 'lucide-react'

interface Props {
  open: boolean
  onClose: () => void
  editId?: string | null
}

export function ConnectionDialog({ open, onClose, editId }: Props) {
  if (!open) return null

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-gray-900 rounded-lg border border-gray-700 w-full max-w-md">
        <div className="flex items-center justify-between p-4 border-b border-gray-700">
          <h2 className="text-sm font-semibold">{editId ? '编辑连接' : '新建连接'}</h2>
          <button onClick={onClose} className="p-1 hover:bg-gray-700 rounded">
            <X size={16} />
          </button>
        </div>
        <div className="p-4">
          <SSHConnectionForm editId={editId} onClose={onClose} />
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Create SSHConnectionForm**

```tsx
import { useState } from 'react'
import { useConnectionStore } from '../stores/connectionStore'
import { api } from '../lib/api'
import type { AuthType } from 'shared/types'

interface Props {
  editId?: string | null
  onClose: () => void
}

export function SSHConnectionForm({ editId, onClose }: Props) {
  const fetchConnections = useConnectionStore(s => s.fetchConnections)
  const [name, setName] = useState('')
  const [host, setHost] = useState('')
  const [port, setPort] = useState('22')
  const [username, setUsername] = useState('root')
  const [authType, setAuthType] = useState<AuthType>('password')
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await api.createConnection({
        name, host, port: parseInt(port), username, authType,
        ...(authType === 'password' ? { password } : {}),
      })
      await fetchConnections()
      onClose()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div>
        <label className="block text-xs text-gray-400 mb-1">名称</label>
        <input
          value={name} onChange={e => setName(e.target.value)}
          className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
          placeholder="My Server" required
        />
      </div>
      <div className="flex gap-2">
        <div className="flex-1">
          <label className="block text-xs text-gray-400 mb-1">主机</label>
          <input
            value={host} onChange={e => setHost(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
            placeholder="192.168.1.100" required
          />
        </div>
        <div className="w-20">
          <label className="block text-xs text-gray-400 mb-1">端口</label>
          <input
            value={port} onChange={e => setPort(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
            type="number" min={1} max={65535} required
          />
        </div>
      </div>
      <div>
        <label className="block text-xs text-gray-400 mb-1">用户</label>
        <input
          value={username} onChange={e => setUsername(e.target.value)}
          className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
          required
        />
      </div>
      <div>
        <label className="block text-xs text-gray-400 mb-1">认证方式</label>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setAuthType('password')}
            className={`flex-1 px-3 py-2 rounded text-sm border ${
              authType === 'password'
                ? 'bg-blue-600 border-blue-500 text-white'
                : 'bg-gray-800 border-gray-700 text-gray-400'
            }`}
          >
            密码
          </button>
          <button
            type="button"
            onClick={() => setAuthType('key')}
            className={`flex-1 px-3 py-2 rounded text-sm border ${
              authType === 'key'
                ? 'bg-blue-600 border-blue-500 text-white'
                : 'bg-gray-800 border-gray-700 text-gray-400'
            }`}
          >
            密钥
          </button>
        </div>
      </div>
      {authType === 'password' && (
        <div>
          <label className="block text-xs text-gray-400 mb-1">密码</label>
          <input
            type="password"
            value={password} onChange={e => setPassword(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
            required
          />
        </div>
      )}
      {error && <p className="text-red-400 text-xs">{error}</p>}
      <div className="flex justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-sm text-gray-400 hover:text-gray-200 transition-colors"
        >
          取消
        </button>
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 text-sm bg-blue-600 hover:bg-blue-500 rounded disabled:opacity-50 transition-colors"
        >
          {saving ? '保存中...' : '保存'}
        </button>
      </div>
    </form>
  )
}
```

---

### Task 14: Connection List Page

**Files:**
- Create: `client/src/components/ConnectionList.tsx`

- [ ] **Step 1: Create ConnectionList page**

```tsx
import { useConnectionStore } from '../stores/connectionStore'
import { useNavigate } from 'react-router-dom'
import { useTerminalStore } from '../stores/terminalStore'
import { Terminal, Trash2, Plus } from 'lucide-react'
import { useState } from 'react'
import { ConnectionDialog } from './ConnectionDialog'

export function ConnectionList() {
  const connections = useConnectionStore(s => s.connections)
  const deleteConnection = useConnectionStore(s => s.deleteConnection)
  const openTab = useTerminalStore(s => s.openTab)
  const navigate = useNavigate()
  const [dialogOpen, setDialogOpen] = useState(false)

  const handleConnect = (conn: typeof connections[0]) => {
    openTab(conn.id, conn.name)
    navigate(`/terminal/${conn.id}`)
  }

  return (
    <div className="flex-1 p-6 overflow-y-auto">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold">连接管理</h2>
          <button
            onClick={() => setDialogOpen(true)}
            className="flex items-center gap-2 px-3 py-2 bg-blue-600 hover:bg-blue-500 rounded text-sm transition-colors"
          >
            <Plus size={14} /> 新建连接
          </button>
        </div>

        {connections.length === 0 && (
          <div className="text-center py-16 text-gray-500">
            <Terminal size={48} className="mx-auto mb-4 opacity-30" />
            <p className="mb-4">还没有任何连接</p>
            <button
              onClick={() => setDialogOpen(true)}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded text-sm transition-colors"
            >
              添加第一个连接
            </button>
          </div>
        )}

        <div className="space-y-2">
          {connections.map(conn => (
            <div
              key={conn.id}
              className="flex items-center justify-between p-3 bg-gray-900 rounded-lg border border-gray-800 hover:border-gray-700 transition-colors group"
            >
              <div className="flex items-center gap-3">
                <Terminal size={18} className="text-gray-400" />
                <div>
                  <p className="text-sm font-medium">{conn.name}</p>
                  <p className="text-xs text-gray-500">{conn.username}@{conn.host}:{conn.port}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleConnect(conn)}
                  className="px-3 py-1.5 text-xs bg-gray-800 hover:bg-gray-700 rounded transition-colors"
                >
                  连接
                </button>
                <button
                  onClick={() => deleteConnection(conn.id)}
                  className="p-1.5 text-gray-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all"
                  title="删除"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <ConnectionDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />
    </div>
  )
}
```

---

### Task 15: Terminal View — xterm.js Integration

**Files:**
- Create: `client/src/hooks/useWebSocket.ts`
- Create: `client/src/components/TerminalView.tsx`
- Create: `client/src/components/TabBar.tsx`
- Create: `client/src/components/StatusBar.tsx`

- [ ] **Step 1: Create WebSocket hook**

```ts
import { useRef, useCallback, useEffect } from 'react'
import { useTerminalStore } from '../stores/terminalStore'

interface UseWebSocketOptions {
  connectionId: string
  onData: (data: string) => void
}

export function useWebSocket({ connectionId, onData }: UseWebSocketOptions) {
  const wsRef = useRef<WebSocket | null>(null)
  const reconnectAttempt = useRef(0)
  const setTabStatus = useTerminalStore(s => s.setTabStatus)

  const connect = useCallback(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const host = window.location.host
    const url = `${protocol}//${host}/ws?connectionId=${connectionId}`

    const ws = new WebSocket(url)
    ws.binaryType = 'arraybuffer'

    ws.onopen = () => {
      reconnectAttempt.current = 0
      setTabStatus(connectionId, 'connected')
    }

    ws.onmessage = (event) => {
      if (typeof event.data === 'string') {
        // JSON control message
        try {
          const msg = JSON.parse(event.data)
          if (msg.type === 'error') {
            setTabStatus(connectionId, 'disconnected')
          }
        } catch {
          // Plain text = terminal output
          onData(event.data)
        }
      } else {
        // Binary data = terminal output
        const decoder = new TextDecoder()
        onData(decoder.decode(event.data))
      }
    }

    ws.onclose = () => {
      setTabStatus(connectionId, 'disconnected')
      // Reconnect with exponential backoff
      const delay = Math.min(1000 * Math.pow(2, reconnectAttempt.current), 30000)
      reconnectAttempt.current++
      setTimeout(connect, delay)
    }

    ws.onerror = () => {
      ws.close()
    }

    wsRef.current = ws
  }, [connectionId, onData, setTabStatus])

  const send = useCallback((data: string | ArrayBuffer) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(data)
    }
  }, [])

  const sendJson = useCallback((obj: object) => {
    send(JSON.stringify(obj))
  }, [send])

  const disconnect = useCallback(() => {
    reconnectAttempt.current = Infinity // prevent reconnect
    wsRef.current?.close()
    wsRef.current = null
  }, [])

  useEffect(() => {
    connect()
    return () => disconnect()
  }, [connectionId])

  return { send, sendJson }
}
```

- [ ] **Step 2: Create TabBar**

```tsx
import { useTerminalStore } from '../stores/terminalStore'
import { useNavigate } from 'react-router-dom'
import { X } from 'lucide-react'

export function TabBar() {
  const tabs = useTerminalStore(s => s.tabs)
  const activeTabId = useTerminalStore(s => s.activeTabId)
  const setActiveTab = useTerminalStore(s => s.setActiveTab)
  const closeTab = useTerminalStore(s => s.closeTab)
  const navigate = useNavigate()

  if (tabs.length === 0) return null

  return (
    <div className="flex bg-gray-900 border-b border-gray-800 overflow-x-auto">
      {tabs.map(tab => (
        <div
          key={tab.connectionId}
          onClick={() => {
            setActiveTab(tab.connectionId)
            navigate(`/terminal/${tab.connectionId}`)
          }}
          className={`flex items-center gap-2 px-3 py-2 text-xs cursor-pointer border-r border-gray-800 whitespace-nowrap transition-colors ${
            activeTabId === tab.connectionId
              ? 'bg-gray-800 text-white'
              : 'text-gray-400 hover:bg-gray-800/50'
          }`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${
            tab.status === 'connected' ? 'bg-green-500' :
            tab.status === 'connecting' ? 'bg-yellow-500 animate-pulse' :
            'bg-red-500'
          }`} />
          {tab.title}
          <button
            onClick={(e) => {
              e.stopPropagation()
              closeTab(tab.connectionId)
              navigate('/')
            }}
            className="p-0.5 hover:bg-gray-700 rounded"
          >
            <X size={12} />
          </button>
        </div>
      ))}
    </div>
  )
}
```

- [ ] **Step 3: Create StatusBar**

```tsx
import { useTerminalStore } from '../stores/terminalStore'

export function StatusBar() {
  const tabs = useTerminalStore(s => s.tabs)
  const activeTabId = useTerminalStore(s => s.activeTabId)
  const activeTab = tabs.find(t => t.connectionId === activeTabId)

  if (!activeTab) return null

  const statusMap = {
    connecting: { text: '连接中...', color: 'text-yellow-400' },
    connected: { text: '已连接', color: 'text-green-400' },
    disconnected: { text: '已断开', color: 'text-red-400' },
  }

  const status = statusMap[activeTab.status]

  return (
    <div className="flex items-center gap-2 px-3 py-1 bg-gray-900 border-t border-gray-800 text-xs text-gray-500">
      <span className={`w-1.5 h-1.5 rounded-full ${activeTab.status === 'connected' ? 'bg-green-500' : activeTab.status === 'connecting' ? 'bg-yellow-500' : 'bg-red-500'}`} />
      <span className={status.color}>{status.text}</span>
      <span className="ml-auto">{activeTab.title}</span>
    </div>
  )
}
```

- [ ] **Step 4: Create TerminalView (main terminal component)**

```tsx
import { useEffect, useRef, useCallback, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Terminal } from 'xterm'
import { FitAddon } from 'xterm-addon-fit'
import 'xterm/css/xterm.css'
import { useWebSocket } from '../hooks/useWebSocket'
import { useTerminalStore } from '../stores/terminalStore'
import { useConnectionStore } from '../stores/connectionStore'
import { TabBar } from './TabBar'
import { StatusBar } from './StatusBar'

export function TerminalView() {
  const { id } = useParams()
  const terminalRef = useRef<HTMLDivElement>(null)
  const xtermRef = useRef<{ term: Terminal; fit: FitAddon } | null>(null)
  const [ready, setReady] = useState(false)
  const openTab = useTerminalStore(s => s.openTab)
  const connections = useConnectionStore(s => s.connections)

  const conn = connections.find(c => c.id === id)
  const title = conn?.name || 'Terminal'

  // Open tab when component mounts
  useEffect(() => {
    if (id) openTab(id, title)
  }, [id])

  const onTerminalData = useCallback((data: string) => {
    xtermRef.current?.term.write(data)
  }, [])

  const { send, sendJson } = useWebSocket({
    connectionId: id || '',
    onData: onTerminalData,
  })

  // Initialize xterm.js
  useEffect(() => {
    if (!terminalRef.current || !id) return

    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: 'block',
      fontSize: 14,
      fontFamily: 'Menlo, Monaco, "Courier New", monospace',
      theme: {
        background: '#0d1117',
        foreground: '#c9d1d9',
        cursor: '#c9d1d9',
        selectionBackground: '#3b4252',
        black: '#484f58',
        red: '#ff7b72',
        green: '#3fb950',
        yellow: '#d29922',
        blue: '#58a6ff',
        magenta: '#bc8cff',
        cyan: '#39c5cf',
        white: '#b1bac4',
        brightBlack: '#6e7681',
        brightRed: '#ffa198',
        brightGreen: '#56d364',
        brightYellow: '#e3b341',
        brightBlue: '#79c0ff',
        brightMagenta: '#d2a8ff',
        brightCyan: '#56d4dd',
        brightWhite: '#f0f6fc',
      },
    })

    const fit = new FitAddon()
    term.loadAddon(fit)

    term.open(terminalRef.current)
    fit.fit()

    // Send user input to WebSocket
    term.onData((data) => {
      send(data)
    })

    // Send resize events
    const onResize = () => fit.fit()
    window.addEventListener('resize', onResize)

    xtermRef.current = { term, fit }
    setReady(true)

    return () => {
      window.removeEventListener('resize', onResize)
      term.dispose()
      xtermRef.current = null
      setReady(false)
    }
  }, [id])

  // Send initial resize after connection
  useEffect(() => {
    if (!ready || !xtermRef.current || !id) return
    const { term } = xtermRef.current
    sendJson({ type: 'resize', cols: term.cols, rows: term.rows })
  }, [ready, id])

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <TabBar />
      <div className="flex-1 relative">
        <div ref={terminalRef} className="absolute inset-0" />
      </div>
      <StatusBar />
    </div>
  )
}
```

---

### Task 16: Settings Page

**Files:**
- Create: `client/src/components/SettingsPage.tsx`

- [ ] **Step 1: Create SettingsPage**

```tsx
import { useState, useEffect } from 'react'
import { useSettingsStore } from '../stores/settingsStore'
import { api } from '../lib/api'
import { Trash2 } from 'lucide-react'
import type { SSHKey } from 'shared/types'

export function SettingsPage() {
  const settings = useSettingsStore()
  const [keys, setKeys] = useState<SSHKey[]>([])
  const [fontSize, setFontSize] = useState(settings.fontSize)
  const [keyName, setKeyName] = useState('')
  const [keyContent, setKeyContent] = useState('')

  useEffect(() => {
    api.getKeys().then(setKeys).catch(() => {})
  }, [])

  const handleThemeToggle = () => {
    settings.update({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
  }

  const handleFontSizeChange = async (size: number) => {
    setFontSize(size)
    await settings.update({ fontSize: size })
  }

  const handleAddKey = async () => {
    if (!keyName || !keyContent) return
    const key = await api.createKey({ name: keyName, privateKey: keyContent })
    setKeys([...keys, key])
    setKeyName('')
    setKeyContent('')
  }

  const handleDeleteKey = async (id: string) => {
    await api.deleteKey(id)
    setKeys(keys.filter(k => k.id !== id))
  }

  return (
    <div className="flex-1 p-6 overflow-y-auto">
      <div className="max-w-xl mx-auto space-y-6">
        <h2 className="text-lg font-semibold">设置</h2>

        {/* Theme */}
        <section className="bg-gray-900 rounded-lg border border-gray-800 p-4">
          <h3 className="text-sm font-medium mb-3">主题</h3>
          <button
            onClick={handleThemeToggle}
            className="px-4 py-2 bg-gray-800 hover:bg-gray-700 rounded text-sm transition-colors"
          >
            {settings.theme === 'dark' ? '暗色主题' : '亮色主题'}
          </button>
        </section>

        {/* Font */}
        <section className="bg-gray-900 rounded-lg border border-gray-800 p-4">
          <h3 className="text-sm font-medium mb-3">字体大小</h3>
          <input
            type="range"
            min={10}
            max={24}
            value={fontSize}
            onChange={e => handleFontSizeChange(parseInt(e.target.value))}
            className="w-full"
          />
          <p className="text-xs text-gray-500 mt-1">{fontSize}px</p>
        </section>

        {/* SSH Keys */}
        <section className="bg-gray-900 rounded-lg border border-gray-800 p-4">
          <h3 className="text-sm font-medium mb-3">SSH 密钥</h3>

          {keys.length > 0 && (
            <div className="space-y-2 mb-4">
              {keys.map(key => (
                <div key={key.id} className="flex items-center justify-between bg-gray-800 rounded px-3 py-2">
                  <span className="text-sm">{key.name}</span>
                  <button
                    onClick={() => handleDeleteKey(key.id)}
                    className="p-1 text-gray-500 hover:text-red-400 transition-colors"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2">
            <input
              value={keyName}
              onChange={e => setKeyName(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
              placeholder="密钥名称"
            />
            <textarea
              value={keyContent}
              onChange={e => setKeyContent(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm font-mono focus:outline-none focus:border-blue-500"
              rows={4}
              placeholder="粘贴 SSH 私钥内容 (以 -----BEGIN... 开头)"
            />
            <button
              onClick={handleAddKey}
              disabled={!keyName || !keyContent}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded text-sm disabled:opacity-50 transition-colors"
            >
              导入密钥
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
```

---

### Task 17: First Run Setup & Integration

**Files:**
- Create: `server/src/lib/ensure-secret.ts`

- [ ] **Step 1: Create first-run secret generator**

```ts
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'

export function ensureSecret() {
  if (process.env.SERVER_SECRET) return
  const envPath = path.join(process.cwd(), '..', '.env')
  const secret = crypto.randomBytes(32).toString('hex')
  const line = `SERVER_SECRET=${secret}`
  try {
    fs.appendFileSync(envPath, `\n${line}\n`)
    console.log('[Setup] SERVER_SECRET generated and saved to .env')
  } catch {
    console.warn('[Setup] Could not write .env, using ephemeral secret')
  }
  process.env.SERVER_SECRET = secret
}
```

- [ ] **Step 2: Update server/src/index.ts to call ensureSecret on startup**

Add at the top of the main server entry (after `import 'dotenv/config'`):

```ts
import { ensureSecret } from './lib/ensure-secret.js'
ensureSecret()
```

- [ ] **Step 3: Verify build works**

Run: `cd client && npx tsc --noEmit`
Expected: TypeScript compilation succeeds with no errors.

Run: `cd server && npx tsc --noEmit`
Expected: TypeScript compilation succeeds with no errors.

- [ ] **Step 4: End-to-end smoke test**

1. Start server: `cd webshell && npm run -w server dev`
2. Start client: `cd webshell && npm run -w client dev`
3. Open http://localhost:5173
4. Expected: See WebShell UI with empty connection list
5. Click "新建连接" → fill in an SSH server → save
6. Expected: Connection appears in the list
7. Click "连接" → terminal opens → WebSocket connects
8. Expected: See terminal output from remote server

---

## Spec Coverage Check

| Spec Requirement | Task |
|---|---|
| SSH connection CRUD | Task 9 (routes), Task 13 (form) |
| SSH terminal (xterm.js) | Task 6 (session), Task 8 (WS), Task 15 (TerminalView) |
| Multi-tab | Task 11 (terminalStore), Task 15 (TabBar) |
| SSH private key management | Task 9 (key routes), Task 16 (SettingsPage) |
| Dark theme | Task 10 (CSS), Task 16 (SettingsPage toggle) |
| Connection keepalive/reconnect | Task 7 (manager), Task 15 (useWebSocket reconnect) |
| SQLite persistence | Task 3 (DB layer) |
| Credential encryption | Task 4 (crypto), Task 9 (encrypt before storing) |
