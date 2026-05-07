import { useTerminalStore } from '../stores/terminalStore'
import { useNavigate, useLocation } from 'react-router-dom'
import { X } from 'lucide-react'

export function TabBar() {
  const tabs = useTerminalStore(s => s.tabs)
  const activeTabId = useTerminalStore(s => s.activeTabId)
  const setActiveTab = useTerminalStore(s => s.setActiveTab)
  const closeTab = useTerminalStore(s => s.closeTab)
  const navigate = useNavigate()
  const location = useLocation()

  if (tabs.length === 0) return null

  return (
    <div className="flex bg-gray-900 border-b border-gray-800 overflow-x-auto">
      {tabs.map(tab => (
        <div
          key={tab.connectionId}
          onClick={() => {
            setActiveTab(tab.connectionId)
            navigate(`/terminal/${tab.connectionId}`)
          }}
          className={`flex items-center gap-2 px-3 py-2 text-xs cursor-pointer border-r border-gray-800 whitespace-nowrap transition-colors ${
            activeTabId === tab.connectionId
              ? 'bg-gray-800 text-white'
              : 'text-gray-400 hover:bg-gray-800/50'
          }`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${
            tab.status === 'connected' ? 'bg-green-500' :
            tab.status === 'connecting' ? 'bg-yellow-500 animate-pulse' :
            'bg-red-500'
          }`} />
          {tab.title}
          <button
            onClick={(e) => {
              e.stopPropagation()
              closeTab(tab.connectionId)
              if (location.pathname.startsWith('/terminal/')) {
                const state = useTerminalStore.getState()
                navigate(state.activeTabId ? `/terminal/${state.activeTabId}` : '/')
              }
            }}
            className="p-0.5 hover:bg-gray-700 rounded"
          >
            <X size={12} />
          </button>
        </div>
      ))}
    </div>
  )
}
