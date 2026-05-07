import { useState, useEffect } from 'react'
import { useConnectionStore } from '../stores/connectionStore'
import { api } from '../lib/api'
import type { AuthType, SSHKey } from 'shared/types'

interface Props {
  editId?: string | null
  onClose: () => void
}

export function SSHConnectionForm({ editId, onClose }: Props) {
  const fetchConnections = useConnectionStore(s => s.fetchConnections)
  const [keys, setKeys] = useState<SSHKey[]>([])
  const [loading, setLoading] = useState(!!editId)
  const [name, setName] = useState('')
  const [host, setHost] = useState('')
  const [port, setPort] = useState('22')
  const [username, setUsername] = useState('root')
  const [authType, setAuthType] = useState<AuthType>('password')
  const [password, setPassword] = useState('')
  const [selectedKeyId, setSelectedKeyId] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    api.getKeys().then(setKeys).catch(() => {})
    if (editId) {
      api.getConnection(editId).then((conn) => {
        setName(conn.name)
        setHost(conn.host)
        setPort(String(conn.port))
        setUsername(conn.username)
        setAuthType(conn.authType)
        if (conn.keyId) setSelectedKeyId(conn.keyId)
        setLoading(false)
      }).catch(() => {
        setError('Failed to load connection')
        setLoading(false)
      })
    }
  }, [editId])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const body: any = {
        name, host, port: parseInt(port), username, authType,
      }
      if (authType === 'password') {
        body.password = password
      } else {
        body.keyId = selectedKeyId
      }

      if (editId) {
        await api.updateConnection(editId, body)
      } else {
        await api.createConnection(body)
      }
      await fetchConnections()
      onClose()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <div className="text-center py-8 text-sm text-gray-500">加载中...</div>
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
          <label className="block text-xs text-gray-400 mb-1">
            {editId ? '新密码 (留空不变)' : '密码'}
          </label>
          <input
            type="password"
            value={password} onChange={e => setPassword(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
            required={!editId}
          />
        </div>
      )}

      {authType === 'key' && (
        <div>
          <label className="block text-xs text-gray-400 mb-1">选择密钥</label>
          {keys.length === 0 ? (
            <p className="text-xs text-yellow-400">
              还没有导入密钥，请先在 <span className="underline">设置 → SSH 密钥</span> 中导入
            </p>
          ) : (
            <select
              value={selectedKeyId}
              onChange={e => setSelectedKeyId(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
              required
            >
              <option value="">-- 选择密钥 --</option>
              {keys.map(k => (
                <option key={k.id} value={k.id}>{k.name}</option>
              ))}
            </select>
          )}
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
          {saving ? '保存中...' : (editId ? '更新' : '保存')}
        </button>
      </div>
    </form>
  )
}
