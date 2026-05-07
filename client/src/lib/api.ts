import type { Connection, CreateConnectionBody, SSHKey, CreateKeyBody, AppSettings, DatabaseConnection as DBConnection, CreateDBConnectionBody, QueryResult, ColumnInfo, TableInfo, SchemaInfo, SFTPEntry, SFTPFileContent, SFTPFileSearchResult } from 'shared/types'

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
  getTableData: (id: string, database: string, table: string, page?: number, pageSize?: number, sortColumn?: string, sortOrder?: string) => {
    let url = `/databases/${id}/data?database=${encodeURIComponent(database)}&table=${encodeURIComponent(table)}&page=${page || 1}&pageSize=${pageSize || 50}`
    if (sortColumn) url += `&sortColumn=${encodeURIComponent(sortColumn)}&sortOrder=${sortOrder || 'asc'}`
    return request<any>(url)
  },
  updateCellData: (id: string, database: string, table: string, column: string, value: any, primaryKeyColumn: string, primaryKeyValue: any) =>
    request<any>(`/databases/${id}/data/update`, { method: 'POST', body: JSON.stringify({ database, table, column, value, primaryKeyColumn, primaryKeyValue }) }),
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

  // SFTP
  sftpConnect: (id: string) =>
    request<{ success: boolean }>(`/sftp/${id}/connect`, { method: 'POST' }),
  sftpDisconnect: (id: string) =>
    request<{ success: boolean }>(`/sftp/${id}/disconnect`, { method: 'POST' }),
  sftpStatus: (id: string) =>
    request<{ connected: boolean }>(`/sftp/${id}/status`),
  sftpListDir: (id: string, path: string) =>
    request<{ entries: SFTPEntry[]; path: string }>(`/sftp/${id}/list?path=${encodeURIComponent(path)}`),
  sftpStat: (id: string, path: string) =>
    request<any>(`/sftp/${id}/stat?path=${encodeURIComponent(path)}`),
  sftpReadFile: (id: string, path: string) =>
    request<SFTPFileContent>(`/sftp/${id}/read?path=${encodeURIComponent(path)}`),
  sftpWriteFile: (id: string, path: string, content: string) =>
    request<{ success: boolean }>(`/sftp/${id}/write`, { method: 'POST', body: JSON.stringify({ path, content }) }),
  sftpMkdir: (id: string, path: string) =>
    request<{ success: boolean }>(`/sftp/${id}/mkdir`, { method: 'POST', body: JSON.stringify({ path }) }),
  sftpRename: (id: string, source: string, destination: string) =>
    request<{ success: boolean }>(`/sftp/${id}/rename`, { method: 'POST', body: JSON.stringify({ source, destination }) }),
  sftpDeleteFile: (id: string, path: string) =>
    request<{ success: boolean }>(`/sftp/${id}/remove?path=${encodeURIComponent(path)}`, { method: 'DELETE' }),
  sftpDeleteDir: (id: string, path: string) =>
    request<{ success: boolean }>(`/sftp/${id}/rmdir?path=${encodeURIComponent(path)}`, { method: 'DELETE' }),
  sftpChmod: (id: string, path: string, mode: number) =>
    request<{ success: boolean }>(`/sftp/${id}/chmod`, { method: 'POST', body: JSON.stringify({ path, mode }) }),
  sftpCreateFile: (id: string, path: string) =>
    request<{ success: boolean }>(`/sftp/${id}/create-file`, { method: 'POST', body: JSON.stringify({ path }) }),
  sftpSearch: (id: string, path: string, pattern: string) =>
    request<SFTPFileSearchResult[]>(`/sftp/${id}/search?path=${encodeURIComponent(path)}&pattern=${encodeURIComponent(pattern)}`),
  sftpDownloadUrl: (id: string, path: string) =>
    `${BASE}/sftp/${id}/download?path=${encodeURIComponent(path)}`,
  sftpUpload: async (id: string, destPath: string, file: File) => {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('path', destPath)
    const res = await fetch(`${BASE}/sftp/${id}/upload`, { method: 'POST', body: formData })
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }))
      throw new Error(err.error || 'Upload failed')
    }
    return res.json()
  },
}
