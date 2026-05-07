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
