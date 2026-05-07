import { X, Terminal } from 'lucide-react'
import { api } from '../lib/api'
import { useConnectionStore } from '../stores/connectionStore'
import { useTerminalStore } from '../stores/terminalStore'
import { useNavigate } from 'react-router-dom'
import { useState } from 'react'

interface Props {
  open: boolean
  onClose: () => void
}

export function QuickConnect({ open, onClose }: Props) {
  const fetchConnections = useConnectionStore(s => s.fetchConnections)
  const openTab = useTerminalStore(s => s.openTab)
  const navigate = useNavigate()

  const [host, setHost] = useState('')
  const [port, setPort] = useState('22')
  const [username, setUsername] = useState('root')
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  if (!open) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const conn = await api.createConnection({
        name: `${username}@${host}:${port}`,
        host,
        port: parseInt(port),
        username,
        authType: 'password',
        password,
        groupName: 'Quick Connect',
      })
      await fetchConnections()
      openTab(conn.id, conn.name)
      navigate(`/terminal/${conn.id}`)
      onClose()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-gray-900 rounded-lg border border-gray-700 w-full max-w-sm">
        <div className="flex items-center justify-between p-4 border-b border-gray-700">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Terminal size={16} /> 快速连接
          </h2>
          <button onClick={onClose} className="p-1 hover:bg-gray-700 rounded">
            <X size={16} />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-4 space-y-3">
          <div>
            <label className="block text-xs text-gray-400 mb-1">主机</label>
            <input
              value={host}
              onChange={e => setHost(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
              placeholder="192.168.1.100"
              required
            />
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="block text-xs text-gray-400 mb-1">端口</label>
              <input
                value={port}
                onChange={e => setPort(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
                type="number"
                min={1}
                max={65535}
                required
              />
            </div>
            <div className="flex-1">
              <label className="block text-xs text-gray-400 mb-1">用户</label>
              <input
                value={username}
                onChange={e => setUsername(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
                required
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-gray-400 mb-1">密码</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
              required
            />
          </div>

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
              {saving ? '连接中...' : '连接'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
