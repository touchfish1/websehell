import { useState } from 'react'
import { api } from '../lib/api'
import { useConnectionStore } from '../stores/connectionStore'
import { X } from 'lucide-react'

interface Props {
  editId?: string | null
  initial?: { name: string; host: string; port: number; username: string; defaultDatabase?: string; type?: string; sshConnectionId?: string }
  onClose: () => void
  onSuccess: () => void
}

export function DBConnectionForm({ editId, initial, onClose, onSuccess }: Props) {
  const sshConnections = useConnectionStore(s => s.connections)
  const [name, setName] = useState(initial?.name || '')
  const [type, setType] = useState<'mysql' | 'postgresql' | 'redis'>((initial?.type as any) || 'mysql')
  const [host, setHost] = useState(initial?.host || '')
  const [port, setPort] = useState(String(initial?.port || 3306))
  const [username, setUsername] = useState(initial?.username || 'root')
  const [password, setPassword] = useState('')
  const [defaultDb, setDefaultDb] = useState(initial?.defaultDatabase || '')
  const [sshConnectionId, setSshConnectionId] = useState(initial?.sshConnectionId || '')
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ success?: boolean; message?: string }>({})
  const [error, setError] = useState('')

  const defaultPorts: Record<string, string> = { mysql: '3306', postgresql: '5432', redis: '6379' }

  const handleTypeChange = (newType: 'mysql' | 'postgresql' | 'redis') => {
    setType(newType)
    if (port === defaultPorts[type]) setPort(defaultPorts[newType])
    if (newType !== 'mysql') { setUsername(newType === 'redis' ? '' : 'postgres') }
  }

  const handleTest = async () => {
    setTesting(true); setTestResult({})
    try {
      const res = await api.testDBConnection('_new', { type, host, port: parseInt(port), username, password })
      setTestResult(res)
    } catch (err: any) { setTestResult({ success: false, message: err.message }) }
    setTesting(false)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true); setError('')
    try {
      const body: any = { name, type, host, port: parseInt(port), username, password, defaultDatabase: defaultDb || undefined, sshConnectionId: sshConnectionId || undefined }
      if (editId) await api.updateDBConnection(editId, body)
      else await api.createDBConnection(body)
      onSuccess(); onClose()
    } catch (err: any) { setError(err.message) }
    setSaving(false)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-medium">{editId ? '编辑数据库连接' : '新建数据库连接'}</h3>
        <button type="button" onClick={onClose} className="p-1 hover:bg-gray-700 rounded"><X size={14} /></button>
      </div>

      {/* Type selector */}
      <div>
        <label className="block text-xs text-gray-400 mb-1">类型</label>
        <div className="flex gap-2">
          {(['mysql', 'postgresql', 'redis'] as const).map(t => (
            <button key={t} type="button" onClick={() => handleTypeChange(t)}
              className={`flex-1 px-3 py-2 rounded text-sm border ${type === t ? 'bg-blue-600 border-blue-500 text-white' : 'bg-gray-800 border-gray-700 text-gray-400'}`}>
              {t === 'mysql' ? 'MySQL' : t === 'postgresql' ? 'PostgreSQL' : 'Redis'}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-xs text-gray-400 mb-1">名称</label>
        <input value={name} onChange={e => setName(e.target.value)}
          className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500" placeholder="My Server" required />
      </div>

      <div className="flex gap-2">
        <div className="flex-1">
          <label className="block text-xs text-gray-400 mb-1">主机</label>
          <input value={host} onChange={e => setHost(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500" placeholder="127.0.0.1" required />
        </div>
        <div className="w-20">
          <label className="block text-xs text-gray-400 mb-1">端口</label>
          <input value={port} onChange={e => setPort(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500" type="number" min={1} max={65535} required />
        </div>
      </div>

      {type !== 'redis' && (
        <div>
          <label className="block text-xs text-gray-400 mb-1">用户</label>
          <input value={username} onChange={e => setUsername(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500" required />
        </div>
      )}

      <div>
        <label className="block text-xs text-gray-400 mb-1">{editId ? '新密码 (留空不变)' : '密码'}</label>
        <input type="password" value={password} onChange={e => setPassword(e.target.value)}
          className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500" required={!editId} />
      </div>

      {type === 'redis' ? (
        <div>
          <label className="block text-xs text-gray-400 mb-1">DB 索引 (0-15)</label>
          <input type="number" min={0} max={15} value={defaultDb} onChange={e => setDefaultDb(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500" placeholder="0" />
        </div>
      ) : (
        <div>
          <label className="block text-xs text-gray-400 mb-1">默认数据库/模式 (可选)</label>
          <input value={defaultDb} onChange={e => setDefaultDb(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
            placeholder={type === 'postgresql' ? 'public' : 'my_database'} />
        </div>
      )}

      {/* SSH Tunnel */}
      <div>
        <label className="block text-xs text-gray-400 mb-1">SSH 隧道 (可选)</label>
        <select value={sshConnectionId} onChange={e => setSshConnectionId(e.target.value)}
          className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500">
          <option value="">-- 直连 --</option>
          {sshConnections.map(c => (
            <option key={c.id} value={c.id}>{c.name} ({c.host})</option>
          ))}
        </select>
      </div>

      {testResult.message && <p className={`text-xs ${testResult.success ? 'text-green-400' : 'text-red-400'}`}>{testResult.message}</p>}
      {error && <p className="text-red-400 text-xs">{error}</p>}

      <div className="flex justify-between gap-2 pt-2">
        <button type="button" onClick={handleTest} disabled={testing || !host}
          className="px-3 py-2 text-sm bg-gray-700 hover:bg-gray-600 rounded disabled:opacity-50">
          {testing ? '测试中...' : '测试连接'}
        </button>
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-gray-400 hover:text-gray-200">取消</button>
          <button type="submit" disabled={saving}
            className="px-4 py-2 text-sm bg-blue-600 hover:bg-blue-500 rounded disabled:opacity-50">
            {saving ? '保存中...' : (editId ? '更新' : '保存')}
          </button>
        </div>
      </div>
    </form>
  )
}
