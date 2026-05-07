import { useTerminalStore } from '../stores/terminalStore'

export function StatusBar() {
  const tabs = useTerminalStore(s => s.tabs)
  const activeTabId = useTerminalStore(s => s.activeTabId)
  const activeTab = tabs.find(t => t.connectionId === activeTabId)

  if (!activeTab) return null

  const statusMap = {
    connecting: { text: '连接中...', color: 'text-yellow-400' },
    connected: { text: '已连接', color: 'text-green-400' },
    disconnected: { text: '已断开', color: 'text-red-400' },
  }

  const status = statusMap[activeTab.status]

  return (
    <div className="flex items-center gap-2 px-3 py-1 bg-gray-900 border-t border-gray-800 text-xs text-gray-500">
      <span className={`w-1.5 h-1.5 rounded-full ${activeTab.status === 'connected' ? 'bg-green-500' : activeTab.status === 'connecting' ? 'bg-yellow-500' : 'bg-red-500'}`} />
      <span className={status.color}>{status.text}</span>
      <span className="ml-auto">{activeTab.title}</span>
    </div>
  )
}
