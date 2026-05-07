import { NavLink, useNavigate } from 'react-router-dom'
import { Terminal, Settings, Plus } from 'lucide-react'
import { useConnectionStore } from '../stores/connectionStore'
import { useState } from 'react'
import { ConnectionDialog } from './ConnectionDialog'

export function Sidebar() {
  const connections = useConnectionStore(s => s.connections)
  const [dialogOpen, setDialogOpen] = useState(false)

  return (
    <>
      <aside className="w-60 bg-gray-900 border-r border-gray-800 flex flex-col">
        <div className="p-3 border-b border-gray-800 flex items-center justify-between">
          <h1 className="text-sm font-semibold text-gray-100 flex items-center gap-2">
            <Terminal size={16} /> WebShell
          </h1>
          <button
            onClick={() => setDialogOpen(true)}
            className="p-1 hover:bg-gray-700 rounded transition-colors"
            title="新建连接"
          >
            <Plus size={16} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-2 space-y-1">
          {connections.length === 0 && (
            <p className="text-xs text-gray-500 text-center py-4">暂无连接</p>
          )}
          {connections.map(conn => (
            <NavLink
              key={conn.id}
              to={`/terminal/${conn.id}`}
              className={({ isActive }) =>
                `flex items-center gap-2 px-3 py-2 rounded text-sm transition-colors ${
                  isActive
                    ? 'bg-gray-700 text-white'
                    : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'
                }`
              }
            >
              <Terminal size={14} />
              <span className="truncate">{conn.name}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-2 border-t border-gray-800">
          <NavLink
            to="/settings"
            className={({ isActive }) =>
              `flex items-center gap-2 px-3 py-2 rounded text-sm transition-colors ${
                isActive
                  ? 'bg-gray-700 text-white'
                  : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'
              }`
            }
          >
            <Settings size={14} />
            设置
          </NavLink>
        </div>
      </aside>

      <ConnectionDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />
    </>
  )
}
