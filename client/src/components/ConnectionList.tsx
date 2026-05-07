import { useConnectionStore } from '../stores/connectionStore'
import { useNavigate } from 'react-router-dom'
import { useTerminalStore } from '../stores/terminalStore'
import { Terminal, Trash2, Plus, Pencil, Pin, Search } from 'lucide-react'
import { useState, useMemo } from 'react'
import { toast } from 'sonner'
import { ConnectionDialog } from './ConnectionDialog'
import { api } from '../lib/api'
import { Button } from './ui/button'
import { Input } from './ui/input'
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

export function ConnectionList() {
  const connections = useConnectionStore(s => s.connections)
  const deleteConnection = useConnectionStore(s => s.deleteConnection)
  const fetchConnections = useConnectionStore(s => s.fetchConnections)
  const openTab = useTerminalStore(s => s.openTab)
  const navigate = useNavigate()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<typeof connections[0] | null>(null)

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

  const handleConnect = async (conn: typeof connections[0]) => {
    openTab(conn.id, conn.name)
    navigate(`/terminal/${conn.id}`)
    toast.success(`正在连接 ${conn.name}...`)
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    try {
      await deleteConnection(deleteTarget.id)
      // Re-fetch to ensure sync with server
      fetchConnections()
      toast.success(`已删除连接 "${deleteTarget.name}"`)
    } catch (e: any) {
      toast.error('删除失败: ' + (e.message || '未知错误'))
    }
    setDeleteTarget(null)
  }

  const handleTogglePin = async (conn: typeof connections[0]) => {
    try {
      await api.updateConnection(conn.id, { ...conn as any, isPinned: !conn.isPinned })
      fetchConnections()
    } catch {
      toast.error('操作失败')
    }
  }

  return (
    <div className="flex-1 p-6 overflow-y-auto">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">连接管理</h1>
          <Button onClick={() => { setEditId(null); setDialogOpen(true) }}>
            <Plus className="mr-1.5 h-4 w-4" /> 新建连接
          </Button>
        </div>

        {/* Search */}
        <div className="relative mb-6">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="pl-9"
            placeholder="搜索连接..."
          />
        </div>

        {connections.length === 0 && !searchQuery && (
          <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
            <Terminal size={48} className="mb-4 opacity-20" />
            <p className="mb-4 text-sm">还没有任何连接</p>
            <Button onClick={() => { setEditId(null); setDialogOpen(true) }} variant="outline">
              添加第一个连接
            </Button>
          </div>
        )}

        {connections.length > 0 && Object.keys(grouped).length === 0 && (
          <div className="text-center py-8 text-sm text-muted-foreground">没有匹配的连接</div>
        )}

        <div className="space-y-6">
          {Object.entries(grouped).map(([groupName, conns]) => (
            <div key={groupName}>
              <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2 px-1">
                {groupName}
              </h3>
              <div className="space-y-1">
                {conns.map(conn => (
                  <div
                    key={conn.id}
                    className="group flex items-center justify-between rounded-lg border bg-card px-4 py-3 transition-colors hover:bg-accent/50"
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      {conn.isPinned && <Pin className="h-3.5 w-3.5 shrink-0 text-blue-400" />}
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border bg-background">
                        <Terminal className="h-4 w-4 text-muted-foreground" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{conn.name}</p>
                        <p className="text-xs text-muted-foreground truncate">{conn.username}@{conn.host}:{conn.port}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 ml-2">
                      <Button size="sm" variant="secondary" onClick={() => handleConnect(conn)}>连接</Button>
                      <Button
                        size="icon" variant="ghost"
                        className={`h-8 w-8 opacity-0 group-hover:opacity-100 ${conn.isPinned ? 'text-blue-400 opacity-100' : ''}`}
                        onClick={() => handleTogglePin(conn)}
                        title={conn.isPinned ? '取消置顶' : '置顶'}
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon" variant="ghost" className="h-8 w-8 opacity-0 group-hover:opacity-100"
                        onClick={() => { setEditId(conn.id); setDialogOpen(true) }} title="编辑"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon" variant="ghost" className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(conn)} title="删除"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <ConnectionDialog open={dialogOpen} editId={editId} onClose={() => { setDialogOpen(false); setEditId(null) }} />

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
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
