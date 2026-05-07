import type { Connection, CreateConnectionBody, SSHKey, CreateKeyBody, AppSettings, DatabaseConnection as DBConnection, CreateDBConnectionBody, QueryResult, ColumnInfo, TableInfo, SchemaInfo } from 'shared/types'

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

  // Export/Import
  exportConnections: () => request<any>('/connections/export', { method: 'POST' }),
  importConnections: (data: any) =>
    request<{ imported: number; skipped: number }>('/connections/import', { method: 'POST', body: JSON.stringify(data) }),

  // Settings
  getSettings: () => request<AppSettings>('/settings'),
  updateSettings: (body: Partial<AppSettings>) =>
    request<AppSettings>('/settings', { method: 'PUT', body: JSON.stringify(body) }),

  // Database connections
  getDBConnections: () => request<DBConnection[]>('/databases'),
  getDBConnection: (id: string) => request<DBConnection>(`/databases/${id}`),
  createDBConnection: (body: CreateDBConnectionBody) =>
    request<DBConnection>('/databases', { method: 'POST', body: JSON.stringify(body) }),
  updateDBConnection: (id: string, body: CreateDBConnectionBody) =>
    request<DBConnection>(`/databases/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteDBConnection: (id: string) =>
    request<void>(`/databases/${id}`, { method: 'DELETE' }),
  testDBConnection: (id: string, body?: any) =>
    request<{ success: boolean; message?: string }>(`/databases/${id}/test`, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
  connectDB: (id: string) =>
    request<{ success: boolean }>(`/databases/${id}/connect`, { method: 'POST' }),
  disconnectDB: (id: string) =>
    request<{ success: boolean }>(`/databases/${id}/disconnect`, { method: 'POST' }),
  getSchemas: (id: string) => request<SchemaInfo[]>(`/databases/${id}/schemas`),
  getTables: (id: string, database: string) =>
    request<TableInfo[]>(`/databases/${id}/tables?database=${encodeURIComponent(database)}`),
  getColumns: (id: string, database: string, table: string) =>
    request<ColumnInfo[]>(`/databases/${id}/columns?database=${encodeURIComponent(database)}&table=${encodeURIComponent(table)}`),
  getTableData: (id: string, database: string, table: string, page?: number, pageSize?: number) =>
    request<any>(`/databases/${id}/data?database=${encodeURIComponent(database)}&table=${encodeURIComponent(table)}&page=${page || 1}&pageSize=${pageSize || 50}`),
  executeQuery: (id: string, sql: string, database?: string) =>
    request<QueryResult>(`/databases/${id}/query`, { method: 'POST', body: JSON.stringify({ sql, database }) }),

  // Redis
  redisScanKeys: (id: string, pattern?: string, cursor?: string) =>
    request<{ keys: string[]; cursor: string }>(`/databases/${id}/redis/keys?pattern=${encodeURIComponent(pattern || '*')}&cursor=${cursor || '0'}`),
  redisGetKey: (id: string, key: string) =>
    request<any>(`/databases/${id}/redis/key?key=${encodeURIComponent(key)}`),
  redisSetKey: (id: string, key: string, value: string, ttl?: number) =>
    request<any>(`/databases/${id}/redis/key`, { method: 'POST', body: JSON.stringify({ key, value, ttl }) }),
  redisDeleteKey: (id: string, key: string) =>
    request<any>(`/databases/${id}/redis/key?key=${encodeURIComponent(key)}`, { method: 'DELETE' }),
  redisCommand: (id: string, command: string, args: string[]) =>
    request<any>(`/databases/${id}/redis/command`, { method: 'POST', body: JSON.stringify({ command, args }) }),
  redisInfo: (id: string) =>
    request<Record<string, string>>(`/databases/${id}/redis/info`),

  // Export
  exportData: (id: string, sql: string, format: 'csv' | 'json', database?: string) =>
    request<any>(`/databases/${id}/export`, { method: 'POST', body: JSON.stringify({ sql, format, database }) }),
}
