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
  hasPassword: boolean
  groupName: string
  isPinned: boolean
  sortOrder: number
  groupColor?: string
  groupIcon?: string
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
  isPinned?: boolean
  sortOrder?: number
  groupColor?: string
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
  terminalTheme: string
}

// Database connection
export interface DatabaseConnection {
  id: string
  name: string
  type: DBType
  host: string
  port: number
  username: string
  hasPassword: boolean
  defaultDatabase: string | null
  sshConnectionId: string | null
  groupName: string
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export interface CreateDBConnectionBody {
  name: string
  type?: DBType
  host: string
  port?: number
  username: string
  password?: string
  defaultDatabase?: string
  sshConnectionId?: string
  groupName?: string
  sortOrder?: number
}

export interface QueryResult {
  columns: string[]
  rows: any[][]
  rowCount: number
  affectedRows?: number
  duration: number
}

export interface ColumnInfo {
  name: string
  type: string
  nullable: boolean
  key: 'PRI' | 'UNI' | 'MUL' | ''
  defaultValue: string | null
  extra: string
}

export interface TableInfo {
  name: string
  type: 'TABLE' | 'VIEW'
  comment: string
}

export interface SchemaInfo {
  name: string
}

export type DBType = 'mysql' | 'postgresql' | 'redis'

// Redis types
export interface RedisKeyInfo {
  key: string
  type: 'string' | 'list' | 'set' | 'zset' | 'hash' | 'stream' | 'none'
  encoding: string
  idletime: number
  ttl: number
  length?: number
}

export interface RedisValue {
  type: 'string' | 'list' | 'set' | 'zset' | 'hash' | 'stream' | 'none'
  value: any
  ttl: number
}

export type ExportFormat = 'csv' | 'json'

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

// SFTP types
export interface SFTPEntry {
  filename: string
  longname: string
  attrs: {
    mode: number
    size: number
    uid: number
    gid: number
    atime: number
    mtime: number
    isDirectory: boolean
    isFile: boolean
    isSymbolicLink: boolean
  }
}

export interface SFTPFileContent {
  filename: string
  content: string
  isBinary: boolean
  size: number
}

export interface SFTPRenameRequest {
  source: string
  destination: string
}

export interface SFTPChmodRequest {
  path: string
  mode: number
}

export interface SFTPMkdirRequest {
  path: string
}

export interface SFTPDeleteRequest {
  path: string
}

export interface SFTPWriteRequest {
  path: string
  content: string
}

export interface SFTPFileSearchResult {
  path: string
  filename: string
  attrs: {
    size: number
    mtime: number
    isDirectory: boolean
  }
}
