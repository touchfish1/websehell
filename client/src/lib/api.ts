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
