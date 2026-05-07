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
