import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { useConnectionStore } from '../stores/connectionStore'
import { Database, Plus, Trash2, Pencil, Plug, Loader } from 'lucide-react'
import { toast } from 'sonner'
import { DBConnectionForm } from './DBConnectionForm'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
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

const DB_TYPE_BADGES: Record<string, string> = {
  mysql: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
  postgresql: 'bg-indigo-500/10 text-indigo-500 border-indigo-500/20',
  redis: 'bg-red-500/10 text-red-500 border-red-500/20',
}

const DB_TYPE_LABELS: Record<string, string> = {
  mysql: 'MySQL',
  postgresql: 'PostgreSQL',
  redis: 'Redis',
}

export function DBConnectionList() {
  const dbConnections = useConnectionStore(s => s.dbConnections)
  const fetchDBConnections = useConnectionStore(s => s.fetchDBConnections)
  const navigate = useNavigate()
  const [showForm, setShowForm] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [connecting, setConnecting] = useState<Record<string, boolean>>({})
  const [deleteTarget, setDeleteTarget] = useState<typeof dbConnections[0] | null>(null)

  const handleConnect = async (id: string) => {
    setConnecting(s => ({ ...s, [id]: true }))
    try {
      await api.connectDB(id)
      navigate(`/databases/${id}`)
    } catch (e: any) {
      toast.error(e.message || '连接失败')
    }
    setConnecting(s => ({ ...s, [id]: false }))
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    try {
      await api.deleteDBConnection(deleteTarget.id)
      await fetchDBConnections()
      toast.success(`已删除连接 "${deleteTarget.name}"`)
    } catch (e: any) {
      toast.error('删除失败: ' + (e.message || '未知错误'))
    }
    setDeleteTarget(null)
  }

  return (
    <div className="flex-1 p-6 overflow-y-auto">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">数据库连接</h1>
          <Button onClick={() => { setEditId(null); setShowForm(true) }}>
            <Plus className="mr-1.5 h-4 w-4" /> 新建连接
          </Button>
        </div>

        {showForm && (
          <div className="rounded-lg border bg-card p-4 mb-4">
            <DBConnectionForm
              editId={editId}
              onClose={() => { setShowForm(false); setEditId(null) }}
              onSuccess={() => {
                fetchDBConnections()
                toast.success(editId ? '连接已更新' : '连接已创建')
              }}
            />
          </div>
        )}

        {dbConnections.length === 0 && !showForm && (
          <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
            <Database size={48} className="mb-4 opacity-20" />
            <p className="mb-4 text-sm">还没有任何数据库连接</p>
            <Button onClick={() => { setEditId(null); setShowForm(true) }} variant="outline">
              添加第一个连接
            </Button>
          </div>
        )}

        <div className="space-y-2">
          {dbConnections.map(conn => (
            <div
              key={conn.id}
              className="group flex items-center justify-between rounded-lg border bg-card px-4 py-3 transition-colors hover:bg-accent/50"
            >
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border bg-background">
                  <Database className="h-4 w-4 text-emerald-500" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{conn.name}</p>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="outline" className={`px-1.5 py-0 text-[10px] ${DB_TYPE_BADGES[conn.type] || ''}`}>
                      {DB_TYPE_LABELS[conn.type] || conn.type}
                    </Badge>
                    <span>{conn.username}@{conn.host}:{conn.port}</span>
                  </div>
                  {conn.defaultDatabase && (
                    <p className="text-xs text-muted-foreground/60 mt-0.5">默认库: {conn.defaultDatabase}</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0 ml-2">
                <Button size="sm" variant="secondary" onClick={() => handleConnect(conn.id)} disabled={connecting[conn.id]}>
                  {connecting[conn.id] ? <Loader className="h-3 w-3 mr-1 animate-spin" /> : <Plug className="h-3 w-3 mr-1" />}
                  连接
                </Button>
                <Button
                  size="icon" variant="ghost" className="h-8 w-8 opacity-0 group-hover:opacity-100"
                  onClick={() => { setEditId(conn.id); setShowForm(true) }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="icon" variant="ghost" className="h-8 w-8 text-destructive"
                  onClick={() => setDeleteTarget(conn)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => { if (!v) setDeleteTarget(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除</AlertDialogTitle>
            <AlertDialogDescription>
              确定要删除数据库连接 "<strong>{deleteTarget?.name}</strong>" 吗？此操作不可撤销。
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
