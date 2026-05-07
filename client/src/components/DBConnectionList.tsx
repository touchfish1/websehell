import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { useConnectionStore } from '../stores/connectionStore'
import { Database, Plus, Trash2, Pencil, Plug, PlugZap, Loader } from 'lucide-react'
import { DBConnectionForm } from './DBConnectionForm'

export function DBConnectionList() {
  const dbConnections = useConnectionStore(s => s.dbConnections)
  const fetchDBConnections = useConnectionStore(s => s.fetchDBConnections)
  const navigate = useNavigate()
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [connecting, setConnecting] = useState<Record<string, boolean>>({})

  const handleConnect = async (id: string) => {
    setConnecting(s => ({ ...s, [id]: true }))
    try {
      await api.connectDB(id)
      navigate(`/databases/${id}`)
    } catch { /* ignore */ }
    setConnecting(s => ({ ...s, [id]: false }))
  }

  const handleDelete = async (id: string) => {
    if (!confirm('确定删除此数据库连接？')) return
    await api.deleteDBConnection(id)
    fetchDBConnections()
  }

  return (
    <div className="flex-1 p-6 overflow-y-auto">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">数据库连接</h2>
          <button onClick={() => { setEditId(null); setShowForm(true) }}
            className="flex items-center gap-2 px-3 py-2 bg-blue-600 hover:bg-blue-500 rounded text-sm transition-colors">
            <Plus size={14} /> 新建连接
          </button>
        </div>

        {showForm && (
          <div className="bg-gray-900 rounded-lg border border-gray-800 p-4 mb-4">
            <DBConnectionForm
              editId={editId}
              onClose={() => { setShowForm(false); setEditId(null) }}
              onSuccess={fetchDBConnections}
            />
          </div>
        )}

        {dbConnections.length === 0 && !showForm && (
          <div className="text-center py-16 text-gray-500">
            <Database size={48} className="mx-auto mb-4 opacity-30" />
            <p className="mb-4">还没有任何数据库连接</p>
            <button onClick={() => { setEditId(null); setShowForm(true) }}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded text-sm transition-colors">
              添加第一个连接
            </button>
          </div>
        )}

        <div className="space-y-2">
          {dbConnections.map(conn => (
            <div key={conn.id}
              className="flex items-center justify-between p-3 bg-gray-900 rounded-lg border border-gray-800 hover:border-gray-700 transition-colors group">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <Database size={18} className="text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{conn.name}</p>
                  <p className="text-xs text-gray-500 truncate">{conn.type} — {conn.username}@{conn.host}:{conn.port}</p>
                  {conn.defaultDatabase && (
                    <p className="text-xs text-gray-600">默认库: {conn.defaultDatabase}</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 ml-2">
                <button onClick={() => handleConnect(conn.id)} disabled={connecting[conn.id]}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs bg-gray-800 hover:bg-gray-700 rounded transition-colors disabled:opacity-50">
                  {connecting[conn.id] ? <Loader size={12} className="animate-spin" /> : <Plug size={12} />}
                  连接
                </button>
                <button onClick={() => { setEditId(conn.id); setShowForm(true) }}
                  className="p-1.5 text-gray-500 hover:text-blue-400 opacity-0 group-hover:opacity-100 transition-all">
                  <Pencil size={14} />
                </button>
                <button onClick={() => handleDelete(conn.id)}
                  className="p-1.5 text-gray-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all">
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
