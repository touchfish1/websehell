import { NavLink, useNavigate } from 'react-router-dom'
import { Terminal, Settings, Plus, Search, ChevronDown, ChevronRight, Pin, Zap, Database, FolderClosed, Trash2 } from 'lucide-react'
import { useConnectionStore } from '../stores/connectionStore'
import { useUIStore } from '../stores/uiStore'
import { useState, useMemo } from 'react'
import { toast } from 'sonner'
import { ConnectionDialog } from './ConnectionDialog'
import { QuickConnect } from './QuickConnect'
import { Input } from './ui/input'
import { Button } from './ui/button'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from './ui/alert-dialog'

export function Sidebar() {
  const connections = useConnectionStore(s => s.connections)
  const { searchQuery, setSearchQuery, collapsedGroups, toggleGroup } = useUIStore()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [quickOpen, setQuickOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<typeof connections[0] | null>(null)
  const deleteConnection = useConnectionStore(s => s.deleteConnection)
  const fetchConnections = useConnectionStore(s => s.fetchConnections)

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
    for (const g of Object.keys(groups)) {
      groups[g].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0) || a.name.localeCompare(b.name))
    }
    const sorted = Object.entries(groups).sort(([a], [b]) => a.localeCompare(b))
    return Object.fromEntries(sorted)
  }, [connections, searchQuery])

  return (
    <>
      <aside className="w-60 border-r bg-card flex flex-col">
        <div className="flex items-center justify-between border-b px-3 py-2.5">
          <h1 className="text-sm font-semibold flex items-center gap-2">
            <Terminal className="h-4 w-4" /> WebShell
          </h1>
          <div className="flex items-center gap-0.5">
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setQuickOpen(true)} title="快速连接">
              <Zap className="h-3.5 w-3.5" />
            </Button>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setDialogOpen(true)} title="新建连接">
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* Search */}
        <div className="p-2 border-b">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="h-8 pl-7 text-xs"
              placeholder="搜索连接..."
            />
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-2 space-y-1">
          {Object.keys(grouped).length === 0 && (
            <p className="text-xs text-muted-foreground text-center py-4">暂无连接</p>
          )}
          {Object.entries(grouped).map(([groupName, conns]) => (
            <div key={groupName}>
              <button
                onClick={() => toggleGroup(groupName)}
                className="flex items-center gap-1 w-full px-1 py-1 text-xs text-muted-foreground hover:text-foreground"
              >
                {collapsedGroups[groupName] ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                <span>{groupName}</span>
                <span className="text-muted-foreground/50">({conns.length})</span>
              </button>
              {!collapsedGroups[groupName] && conns.map(conn => (
                <div key={conn.id} className="flex items-center gap-0.5 group">
                  <NavLink
                    to={`/terminal/${conn.id}`}
                    className={({ isActive }) =>
                      `flex items-center gap-2 px-3 py-1.5 rounded-md text-sm transition-colors flex-1 min-w-0 ${
                        isActive ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-accent/50 hover:text-accent-foreground'
                      }`
                    }
                  >
                    {conn.isPinned && <Pin className="h-3 w-3 shrink-0 text-blue-400" />}
                    <span className="truncate">{conn.name}</span>
                  </NavLink>
                  <NavLink
                    to={`/sftp/${conn.id}`}
                    className={({ isActive }) =>
                      `flex items-center justify-center h-7 w-7 rounded-md transition-colors shrink-0 opacity-0 group-hover:opacity-100 ${
                        isActive ? 'bg-accent text-accent-foreground opacity-100' : 'text-muted-foreground hover:bg-accent/50 hover:text-accent-foreground'
                      }`
                    }
                    title="文件浏览"
                  >
                    <FolderClosed className="h-3.5 w-3.5" />
                  </NavLink>
                  <button
                    onClick={() => setDeleteTarget(conn)}
                    className="flex items-center justify-center h-7 w-7 rounded-md opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors shrink-0"
                    title="删除"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          ))}
        </nav>

        <div className="p-2 border-t space-y-1">
          <NavLink to="/databases" className={({ isActive }) =>
            `flex items-center gap-2 px-3 py-2 rounded-md text-sm transition-colors ${
              isActive ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-accent/50 hover:text-accent-foreground'
            }`
          }>
            <Database className="h-4 w-4" /> 数据库
          </NavLink>
          <NavLink to="/settings" className={({ isActive }) =>
            `flex items-center gap-2 px-3 py-2 rounded-md text-sm transition-colors ${
              isActive ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-accent/50 hover:text-accent-foreground'
            }`
          }>
            <Settings className="h-4 w-4" /> 设置
          </NavLink>
        </div>
      </aside>

      <ConnectionDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />
      <QuickConnect open={quickOpen} onClose={() => setQuickOpen(false)} />

      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => { if (!v) setDeleteTarget(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除</AlertDialogTitle>
            <AlertDialogDescription>
              确定要删除连接 "<strong>{deleteTarget?.name}</strong>" 吗？此操作不可撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!deleteTarget) return
                try {
                  await deleteConnection(deleteTarget.id)
                  fetchConnections()
                  toast.success(`已删除 "${deleteTarget.name}"`)
                } catch (e: any) {
                  toast.error('删除失败: ' + (e.message || '未知错误'))
                }
                setDeleteTarget(null)
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
