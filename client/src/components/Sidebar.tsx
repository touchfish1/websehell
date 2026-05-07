import { NavLink, useNavigate } from 'react-router-dom'
import { Terminal, Settings, Plus, Search, ChevronDown, ChevronRight, Pin, Zap, Database } from 'lucide-react'
import { useConnectionStore } from '../stores/connectionStore'
import { useUIStore } from '../stores/uiStore'
import { useState, useMemo } from 'react'
import { ConnectionDialog } from './ConnectionDialog'
import { QuickConnect } from './QuickConnect'

export function Sidebar() {
  const connections = useConnectionStore(s => s.connections)
  const { searchQuery, setSearchQuery, collapsedGroups, toggleGroup } = useUIStore()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [quickOpen, setQuickOpen] = useState(false)

  const grouped = useMemo(() => {
    const filtered = connections.filter(c =>
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.host.toLowerCase().includes(searchQuery.toLowerCase())
    )
    const groups: Record<string, typeof filtered> = {}
    for (const conn of filtered) {
      const g = conn.groupName || 'Default'
      if (!groups[g]) groups[g] = []
      groups[g].push(conn)
    }
    // Sort groups, sort connections within groups by sortOrder then name
    for (const g of Object.keys(groups)) {
      groups[g].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0) || a.name.localeCompare(b.name))
    }
    const sorted = Object.entries(groups).sort(([a], [b]) => a.localeCompare(b))
    return Object.fromEntries(sorted)
  }, [connections, searchQuery])

  return (
    <>
      <aside className="w-60 bg-gray-900 border-r border-gray-800 flex flex-col">
        <div className="p-3 border-b border-gray-800 flex items-center justify-between">
          <h1 className="text-sm font-semibold text-gray-100 flex items-center gap-2">
            <Terminal size={16} /> WebShell
          </h1>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setQuickOpen(true)}
              className="p-1 hover:bg-gray-700 rounded transition-colors"
              title="快速连接"
            >
              <Zap size={16} />
            </button>
            <button
              onClick={() => setDialogOpen(true)}
              className="p-1 hover:bg-gray-700 rounded transition-colors"
              title="新建连接"
            >
              <Plus size={16} />
            </button>
          </div>
        </div>

        {/* Search */}
        <div className="p-2 border-b border-gray-800">
          <div className="flex items-center gap-1 bg-gray-800 rounded px-2 py-1">
            <Search size={12} className="text-gray-500" />
            <input
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="bg-transparent text-xs w-full outline-none placeholder-gray-500"
              placeholder="搜索连接..."
            />
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-2 space-y-1">
          {Object.keys(grouped).length === 0 && (
            <p className="text-xs text-gray-500 text-center py-4">暂无连接</p>
          )}
          {Object.entries(grouped).map(([groupName, conns]) => (
            <div key={groupName}>
              <button
                onClick={() => toggleGroup(groupName)}
                className="flex items-center gap-1 w-full px-1 py-1 text-xs text-gray-400 hover:text-gray-200"
              >
                {collapsedGroups[groupName] ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                <span>{groupName}</span>
                <span className="text-gray-600">({conns.length})</span>
              </button>
              {!collapsedGroups[groupName] && conns.map(conn => (
                <NavLink
                  key={conn.id}
                  to={`/terminal/${conn.id}`}
                  className={({ isActive }) =>
                    `flex items-center gap-2 px-3 py-1.5 rounded text-sm transition-colors ${
                      isActive ? 'bg-gray-700 text-white' : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'
                    }`
                  }
                >
                  {conn.isPinned && <Pin size={10} className="text-blue-400 shrink-0" />}
                  <span className="truncate">{conn.name}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="p-2 border-t border-gray-800 space-y-1">
          <NavLink to="/databases" className={({ isActive }) =>
            `flex items-center gap-2 px-3 py-2 rounded text-sm transition-colors ${
              isActive ? 'bg-gray-700 text-white' : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'
            }`
          }>
            <Database size={14} /> 数据库
          </NavLink>
          <NavLink to="/settings" className={({ isActive }) =>
            `flex items-center gap-2 px-3 py-2 rounded text-sm transition-colors ${
              isActive ? 'bg-gray-700 text-white' : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'
            }`
          }>
            <Settings size={14} /> 设置
          </NavLink>
        </div>
      </aside>

      <ConnectionDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />
      <QuickConnect open={quickOpen} onClose={() => setQuickOpen(false)} />
    </>
  )
}
