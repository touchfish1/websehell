import { useConnectionStore } from '../stores/connectionStore'
import { useNavigate } from 'react-router-dom'
import { useTerminalStore } from '../stores/terminalStore'
import { Terminal, Trash2, Plus, Pencil, Pin, Search } from 'lucide-react'
import { useState, useMemo } from 'react'
import { ConnectionDialog } from './ConnectionDialog'
import { api } from '../lib/api'

export function ConnectionList() {
  const connections = useConnectionStore(s => s.connections)
  const deleteConnection = useConnectionStore(s => s.deleteConnection)
  const fetchConnections = useConnectionStore(s => s.fetchConnections)
  const openTab = useTerminalStore(s => s.openTab)
  const navigate = useNavigate()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')

  const filtered = useMemo(() => {
    if (!searchQuery) return connections
    const q = searchQuery.toLowerCase()
    return connections.filter(c =>
      c.name.toLowerCase().includes(q) ||
      c.host.toLowerCase().includes(q) ||
      c.username.toLowerCase().includes(q) ||
      (c.groupName && c.groupName.toLowerCase().includes(q))
    )
  }, [connections, searchQuery])

  const grouped = useMemo(() => {
    const groups: Record<string, typeof filtered> = {}
    const pinned = filtered.filter(c => c.isPinned)
    const unpinned = filtered.filter(c => !c.isPinned)
    if (pinned.length > 0) groups['📌 置顶'] = pinned
    for (const conn of unpinned) {
      const g = conn.groupName || 'Default'
      if (!groups[g]) groups[g] = []
      groups[g].push(conn)
    }
    for (const g of Object.keys(groups)) {
      groups[g].sort((a, b) => a.name.localeCompare(b.name))
    }
    return groups
  }, [filtered])

  const handleConnect = (conn: typeof connections[0]) => {
    openTab(conn.id, conn.name)
    navigate(`/terminal/${conn.id}`)
  }

  return (
    <div className="flex-1 p-6 overflow-y-auto">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">连接管理</h2>
          <button onClick={() => { setEditId(null); setDialogOpen(true) }}
            className="flex items-center gap-2 px-3 py-2 bg-blue-600 hover:bg-blue-500 rounded text-sm transition-colors">
            <Plus size={14} /> 新建连接
          </button>
        </div>

        {/* Search */}
        <div className="relative mb-4">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
            className="w-full bg-gray-900 border border-gray-800 rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-blue-500"
            placeholder="搜索连接..." />
        </div>

        {connections.length === 0 && !searchQuery && (
          <div className="text-center py-16 text-gray-500">
            <Terminal size={48} className="mx-auto mb-4 opacity-30" />
            <p className="mb-4">还没有任何连接</p>
            <button onClick={() => { setEditId(null); setDialogOpen(true) }}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded text-sm transition-colors">
              添加第一个连接
            </button>
          </div>
        )}

        {connections.length > 0 && Object.keys(grouped).length === 0 && (
          <div className="text-center py-8 text-gray-500 text-sm">没有匹配的连接</div>
        )}

        <div className="space-y-4">
          {Object.entries(grouped).map(([groupName, conns]) => (
            <div key={groupName}>
              <h3 className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-2 px-1">
                {groupName}
              </h3>
              <div className="space-y-1">
                {conns.map(conn => (
                  <div key={conn.id}
                    className="flex items-center justify-between p-3 bg-gray-900 rounded-lg border border-gray-800 hover:border-gray-700 transition-colors group"
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      {conn.isPinned && <Pin size={14} className="text-blue-400 shrink-0" />}
                      <Terminal size={18} className="text-gray-400 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{conn.name}</p>
                        <p className="text-xs text-gray-500 truncate">{conn.username}@{conn.host}:{conn.port}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 ml-2">
                      <button onClick={() => handleConnect(conn)}
                        className="px-3 py-1.5 text-xs bg-gray-800 hover:bg-gray-700 rounded transition-colors">连接</button>
                      <button onClick={async () => {
                        await api.updateConnection(conn.id, { ...conn as any, isPinned: !conn.isPinned })
                        fetchConnections()
                      }}
                        className={`p-1.5 ${conn.isPinned ? 'text-blue-400' : 'text-gray-500 hover:text-blue-400'} opacity-0 group-hover:opacity-100 transition-all`}
                        title={conn.isPinned ? '取消置顶' : '置顶'}>
                        <Pin size={14} />
                      </button>
                      <button onClick={() => { setEditId(conn.id); setDialogOpen(true) }}
                        className="p-1.5 text-gray-500 hover:text-blue-400 opacity-0 group-hover:opacity-100 transition-all" title="编辑">
                        <Pencil size={14} />
                      </button>
                      <button onClick={() => deleteConnection(conn.id)}
                        className="p-1.5 text-gray-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all" title="删除">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <ConnectionDialog open={dialogOpen} editId={editId} onClose={() => { setDialogOpen(false); setEditId(null) }} />
    </div>
  )
}
