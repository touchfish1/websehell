import { useConnectionStore } from '../stores/connectionStore'
import { useNavigate } from 'react-router-dom'
import { useTerminalStore } from '../stores/terminalStore'
import { Terminal, Trash2, Plus, Pencil } from 'lucide-react'
import { useState } from 'react'
import { ConnectionDialog } from './ConnectionDialog'

export function ConnectionList() {
  const connections = useConnectionStore(s => s.connections)
  const deleteConnection = useConnectionStore(s => s.deleteConnection)
  const openTab = useTerminalStore(s => s.openTab)
  const navigate = useNavigate()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)

  const handleConnect = (conn: typeof connections[0]) => {
    openTab(conn.id, conn.name)
    navigate(`/terminal/${conn.id}`)
  }

  return (
    <div className="flex-1 p-6 overflow-y-auto">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold">连接管理</h2>
          <button
            onClick={() => { setEditId(null); setDialogOpen(true) }}
            className="flex items-center gap-2 px-3 py-2 bg-blue-600 hover:bg-blue-500 rounded text-sm transition-colors"
          >
            <Plus size={14} /> 新建连接
          </button>
        </div>

        {connections.length === 0 && (
          <div className="text-center py-16 text-gray-500">
            <Terminal size={48} className="mx-auto mb-4 opacity-30" />
            <p className="mb-4">还没有任何连接</p>
            <button
              onClick={() => { setEditId(null); setDialogOpen(true) }}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded text-sm transition-colors"
            >
              添加第一个连接
            </button>
          </div>
        )}

        <div className="space-y-2">
          {connections.map(conn => (
            <div
              key={conn.id}
              className="flex items-center justify-between p-3 bg-gray-900 rounded-lg border border-gray-800 hover:border-gray-700 transition-colors group"
            >
              <div className="flex items-center gap-3">
                <Terminal size={18} className="text-gray-400" />
                <div>
                  <p className="text-sm font-medium">{conn.name}</p>
                  <p className="text-xs text-gray-500">{conn.username}@{conn.host}:{conn.port}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleConnect(conn)}
                  className="px-3 py-1.5 text-xs bg-gray-800 hover:bg-gray-700 rounded transition-colors"
                >
                  连接
                </button>
                <button
                  onClick={() => { setEditId(conn.id); setDialogOpen(true) }}
                  className="p-1.5 text-gray-500 hover:text-blue-400 opacity-0 group-hover:opacity-100 transition-all"
                  title="编辑"
                >
                  <Pencil size={14} />
                </button>
                <button
                  onClick={() => deleteConnection(conn.id)}
                  className="p-1.5 text-gray-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all"
                  title="删除"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <ConnectionDialog open={dialogOpen} editId={editId} onClose={() => { setDialogOpen(false); setEditId(null) }} />
    </div>
  )
}
