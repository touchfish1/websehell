import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useSFTPStore } from '../stores/sftpStore'
import { api } from '../lib/api'
import { SFTPTree } from './SFTPTree'
import { SFTPFileList } from './SFTPFileList'
import { SFTPEditor } from './SFTPEditor'
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from './ui/resizable'
import { ArrowLeft, Plug, PlugZap, Loader, FolderClosed } from 'lucide-react'
import { Button } from './ui/button'
import { toast } from 'sonner'
import type { Connection } from 'shared/types'

export function SFTPBrowser() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const store = useSFTPStore()
  const [connection, setConnection] = useState<Connection | null>(null)
  const [loadingConn, setLoadingConn] = useState(true)

  useEffect(() => {
    if (!id) return
    setLoadingConn(true)
    api.getConnection(id).then(conn => {
      setConnection(conn)
      setLoadingConn(false)
      // Auto-connect
      store.checkStatus(id).then(() => {
        if (!store.connected) {
          store.connect(id).then(() => {
            if (store.error) {
              toast.error('SFTP 连接失败: ' + store.error)
            }
          })
        } else {
          store.listDir(id, '/')
        }
      })
    }).catch(() => {
      setLoadingConn(false)
      navigate('/')
    })
  }, [id])

  const handleConnect = async () => {
    if (!id) return
    await store.connect(id)
    if (store.error) {
      toast.error('连接失败: ' + store.error)
    }
  }

  const handleDisconnect = () => {
    if (!id) return
    store.disconnect(id)
  }

  const handleNavigate = (dirPath: string) => {
    if (!id) return
    store.navigateTo(id, dirPath)
  }

  const handleOpenFile = (filePath: string, filename: string) => {
    store.setEditingFile({ path: filePath, filename })
  }

  if (loadingConn) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loader className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!connection) {
    return (
      <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">
        连接未找到
      </div>
    )
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-2 border-b bg-card">
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => navigate('/')}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <FolderClosed className="h-4 w-4 text-blue-500 shrink-0" />
        <span className="text-sm font-medium">{connection.name}</span>
        <span className="text-xs text-muted-foreground">{connection.host}:{connection.port}</span>
        <div className="flex-1" />
        {store.connected ? (
          <Button size="sm" variant="secondary" onClick={handleDisconnect}>
            <PlugZap className="h-3 w-3 mr-1" /> 断开
          </Button>
        ) : (
          <Button size="sm" onClick={handleConnect} disabled={store.connecting}>
            {store.connecting ? <Loader className="h-3 w-3 mr-1 animate-spin" /> : <Plug className="h-3 w-3 mr-1" />}
            连接
          </Button>
        )}
      </div>

      {/* Error banner */}
      {store.error && store.connected === false && (
        <div className="px-4 py-2 bg-destructive/10 text-destructive text-xs border-b">
          {store.error}
        </div>
      )}

      {/* Body */}
      {!store.connected ? (
        <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">
          点击"连接"按钮以浏览文件系统
        </div>
      ) : store.editingFile ? (
        <SFTPEditor
          connectionId={id!}
          filePath={store.editingFile.path}
          filename={store.editingFile.filename}
          onClose={() => store.setEditingFile(null)}
        />
      ) : (
        <ResizablePanelGroup orientation="horizontal" className="flex-1">
          <ResizablePanel defaultSize={22} minSize={15} maxSize={35}>
            <div className="h-full overflow-auto border-r">
              <div className="px-3 py-1.5 text-xs font-medium text-muted-foreground border-b bg-muted/30">
                文件系统
              </div>
              <SFTPTree
                connectionId={id!}
                onNavigate={handleNavigate}
                currentPath={store.currentPath}
              />
            </div>
          </ResizablePanel>
          <ResizableHandle />
          <ResizablePanel defaultSize={78}>
            <SFTPFileList
              connectionId={id!}
              onOpenFile={handleOpenFile}
              onNavigate={handleNavigate}
            />
          </ResizablePanel>
        </ResizablePanelGroup>
      )}
    </div>
  )
}
