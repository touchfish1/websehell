import { useState, useRef, useCallback } from 'react'
import { useSFTPStore } from '../stores/sftpStore'
import { api } from '../lib/api'
import {
  Folder, File, ArrowUp, RotateCw, Search, Plus,
  Upload, Download, Edit3, Trash2, Copy, Move,
  ChevronRight, Home, X, FilePlus, FolderPlus
} from 'lucide-react'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { toast } from 'sonner'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu'
import type { SFTPEntry } from 'shared/types'

interface SFTPFileListProps {
  connectionId: string
  onOpenFile: (path: string, filename: string) => void
  onNavigate: (path: string) => void
}

const TEXT_EXTENSIONS = new Set([
  '.txt', '.md', '.json', '.xml', '.yml', '.yaml', '.toml', '.ini', '.cfg', '.conf',
  '.js', '.jsx', '.ts', '.tsx', '.vue', '.svelte',
  '.py', '.rb', '.php', '.java', '.go', '.rs', '.swift', '.kt',
  '.c', '.cpp', '.h', '.hpp', '.cs',
  '.html', '.css', '.scss', '.less', '.styl',
  '.sh', '.bash', '.zsh', '.fish',
  '.sql', '.graphql',
  '.env', '.gitignore', '.dockerignore',
  '.yaml', '.yml',
])

export function SFTPFileList({ connectionId, onOpenFile, onNavigate }: SFTPFileListProps) {
  const { entries, currentPath, loading, refresh, navigateTo } = useSFTPStore()
  const [searchQuery, setSearchQuery] = useState('')
  const [showSearch, setShowSearch] = useState(false)
  const [searchResults, setSearchResults] = useState<any[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const uploadFolderInputRef = useRef<HTMLInputElement>(null)
  const [contextMenuTarget, setContextMenuTarget] = useState<SFTPEntry | null>(null)

  const filteredEntries = searchQuery
    ? entries.filter(e => e.filename.toLowerCase().includes(searchQuery.toLowerCase()))
    : entries

  const handleDoubleClick = async (entry: SFTPEntry) => {
    const fullPath = currentPath === '/' ? `/${entry.filename}` : `${currentPath}/${entry.filename}`
    if (entry.attrs.isDirectory) {
      onNavigate(fullPath)
    } else {
      const ext = '.' + entry.filename.split('.').pop()?.toLowerCase()
      if (TEXT_EXTENSIONS.has(ext)) {
        onOpenFile(fullPath, entry.filename)
      } else {
        // Download non-text files
        const url = api.sftpDownloadUrl(connectionId, fullPath)
        window.open(url, '_blank')
      }
    }
  }

  const handleBreadcrumb = (index: number) => {
    if (index === 0) {
      onNavigate('/')
    } else {
      const parts = currentPath.split('/').filter(Boolean)
      const path = '/' + parts.slice(0, index).join('/')
      onNavigate(path)
    }
  }

  const handleSearch = async () => {
    if (!searchQuery.trim()) return
    setSearching(true)
    try {
      const results = await api.sftpSearch(connectionId, '/', searchQuery)
      setSearchResults(results)
      setShowSearch(true)
    } catch (err: any) {
      toast.error('搜索失败: ' + err.message)
    }
    setSearching(false)
  }

  const handleNewFolder = async () => {
    const name = window.prompt('输入文件夹名称:')
    if (!name) return
    const fullPath = currentPath === '/' ? `/${name}` : `${currentPath}/${name}`
    try {
      await api.sftpMkdir(connectionId, fullPath)
      await refresh(connectionId)
      toast.success('文件夹已创建')
    } catch (err: any) {
      toast.error('创建失败: ' + err.message)
    }
  }

  const handleNewFile = async () => {
    const name = window.prompt('输入文件名:')
    if (!name) return
    const fullPath = currentPath === '/' ? `/${name}` : `${currentPath}/${name}`
    try {
      await api.sftpCreateFile(connectionId, fullPath)
      await refresh(connectionId)
      toast.success('文件已创建')
      onOpenFile(fullPath, name)
    } catch (err: any) {
      toast.error('创建失败: ' + err.message)
    }
  }

  const handleRename = async (entry: SFTPEntry) => {
    const fullPath = currentPath === '/' ? `/${entry.filename}` : `${currentPath}/${entry.filename}`
    const newName = window.prompt('新名称:', entry.filename)
    if (!newName || newName === entry.filename) return
    const newPath = currentPath === '/' ? `/${newName}` : `${currentPath}/${newName}`
    try {
      await api.sftpRename(connectionId, fullPath, newPath)
      await refresh(connectionId)
      toast.success('重命名成功')
    } catch (err: any) {
      toast.error('重命名失败: ' + err.message)
    }
  }

  const handleDelete = async (entry: SFTPEntry) => {
    const fullPath = currentPath === '/' ? `/${entry.filename}` : `${currentPath}/${entry.filename}`
    const type = entry.attrs.isDirectory ? '文件夹' : '文件'
    if (!window.confirm(`确定要删除${type} "${entry.filename}" 吗?`)) return
    try {
      if (entry.attrs.isDirectory) {
        await api.sftpDeleteDir(connectionId, fullPath)
      } else {
        await api.sftpDeleteFile(connectionId, fullPath)
      }
      await refresh(connectionId)
      toast.success(`${type}已删除`)
    } catch (err: any) {
      toast.error('删除失败: ' + err.message)
    }
  }

  const handleUpload = useCallback(async (files: FileList) => {
    for (const file of Array.from(files)) {
      try {
        await api.sftpUpload(connectionId, currentPath, file)
        toast.success(`已上传: ${file.name}`)
      } catch (err: any) {
        toast.error(`上传失败 ${file.name}: ${err.message}`)
      }
    }
    await refresh(connectionId)
  }, [connectionId, currentPath, refresh])

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    if (e.dataTransfer.files.length > 0) {
      await handleUpload(e.dataTransfer.files)
    }
  }, [handleUpload])

  const handleContextMenuAction = async (action: string, entry: SFTPEntry) => {
    const fullPath = currentPath === '/' ? `/${entry.filename}` : `${currentPath}/${entry.filename}`
    switch (action) {
      case 'download':
        window.open(api.sftpDownloadUrl(connectionId, fullPath), '_blank')
        break
      case 'rename':
        await handleRename(entry)
        break
      case 'delete':
        await handleDelete(entry)
        break
      case 'copyPath':
        navigator.clipboard.writeText(fullPath)
        toast.success('路径已复制')
        break
      case 'edit':
        if (entry.attrs.isFile) {
          onOpenFile(fullPath, entry.filename)
        }
        break
    }
  }

  const formatSize = (size: number): string => {
    if (size === 0) return '-'
    const units = ['B', 'KB', 'MB', 'GB']
    let i = 0
    let s = size
    while (s >= 1024 && i < units.length - 1) { s /= 1024; i++ }
    return `${s.toFixed(i === 0 ? 0 : 1)} ${units[i]}`
  }

  const formatMode = (mode: number): string => {
    const perms = ['---', '--x', '-w-', '-wx', 'r--', 'r-x', 'rw-', 'rwx']
    const u = (mode >> 6) & 7
    const g = (mode >> 3) & 7
    const o = mode & 7
    const t = mode & 0o4000 ? (o & 1 ? 't' : 'T') : ''
    return `${perms[u]}${perms[g]}${perms[o]}${t}`
  }

  const formatDate = (mtime: number): string => {
    const d = new Date(mtime * 1000)
    return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  const breadcrumbs = currentPath.split('/').filter(Boolean)

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center gap-1 px-3 py-1.5 border-b bg-muted/30">
        {/* Breadcrumb */}
        <nav className="flex items-center gap-0.5 text-xs flex-1 min-w-0">
          <button
            className="flex items-center gap-0.5 px-1.5 py-0.5 rounded hover:bg-accent/50 text-muted-foreground hover:text-foreground"
            onClick={() => onNavigate('/')}
          >
            <Home className="h-3 w-3" />
          </button>
          {breadcrumbs.map((part, i) => (
            <span key={i} className="flex items-center gap-0.5">
              <ChevronRight className="h-3 w-3 text-muted-foreground/50" />
              <button
                className="px-1.5 py-0.5 rounded hover:bg-accent/50"
                onClick={() => handleBreadcrumb(i + 1)}
              >
                {part}
              </button>
            </span>
          ))}
        </nav>

        <div className="flex items-center gap-1">
          {/* Search */}
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={() => { setShowSearch(!showSearch); setSearchQuery('') }}
            title="搜索"
          >
            <Search className="h-3.5 w-3.5" />
          </Button>

          {/* New menu */}
          <DropdownMenu>
            <DropdownMenuTrigger>
              <Button variant="ghost" size="icon" className="h-7 w-7" title="新建">
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={handleNewFile}>
                <FilePlus className="h-4 w-4 mr-2" /> 新建文件
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleNewFolder}>
                <FolderPlus className="h-4 w-4 mr-2" /> 新建文件夹
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Upload */}
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={() => fileInputRef.current?.click()}
            title="上传"
          >
            <Upload className="h-3.5 w-3.5" />
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => e.target.files && handleUpload(e.target.files)}
          />

          {/* Refresh */}
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={() => refresh(connectionId)}
            title="刷新"
          >
            <RotateCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {/* Search bar */}
      {showSearch && (
        <div className="flex items-center gap-2 px-3 py-1.5 border-b">
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            className="h-8 text-xs"
            placeholder="搜索文件名..."
            autoFocus
          />
          <Button size="sm" variant="secondary" className="h-8 text-xs" onClick={handleSearch} disabled={searching}>
            搜索
          </Button>
          <Button size="sm" variant="ghost" className="h-8 w-8 p-0" onClick={() => { setShowSearch(false); setSearchResults(null); setSearchQuery('') }}>
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}

      {/* Search results */}
      {searchResults !== null && (
        <div className="border-b max-h-40 overflow-y-auto bg-muted/20">
          <div className="px-3 py-1 text-xs text-muted-foreground flex items-center gap-2">
            <span>搜索结果 ({searchResults.length})</span>
            <Button variant="ghost" size="sm" className="h-5 text-xs" onClick={() => setSearchResults(null)}>关闭</Button>
          </div>
          {searchResults.map((r, i) => (
            <div
              key={i}
              className="flex items-center gap-2 px-3 py-1 text-xs cursor-pointer hover:bg-accent/50"
              onClick={() => {
                const dirPath = r.attrs.isDirectory ? r.path : r.path.split('/').slice(0, -1).join('/')
                onNavigate(dirPath.startsWith('/') ? dirPath : '/' + dirPath)
                setSearchResults(null)
              }}
            >
              {r.attrs.isDirectory ? <Folder className="h-3 w-3 text-amber-500" /> : <File className="h-3 w-3 text-blue-500" />}
              <span>{r.path}</span>
            </div>
          ))}
        </div>
      )}

      {/* Drop zone */}
      <div
        className={`flex-1 flex flex-col overflow-hidden relative ${dragOver ? 'ring-2 ring-primary ring-inset bg-primary/5' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
      >
        {dragOver && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/80 z-10">
            <div className="text-lg text-muted-foreground flex items-center gap-2">
              <Upload className="h-6 w-6" /> 拖拽文件以上传
            </div>
          </div>
        )}

        {/* File table */}
        <div className="flex-1 overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-xs text-muted-foreground">
                <th className="text-left px-3 py-2 font-medium w-[40%]">名称</th>
                <th className="text-right px-3 py-2 font-medium w-[15%]">大小</th>
                <th className="text-left px-3 py-2 font-medium w-[15%]">类型</th>
                <th className="text-left px-3 py-2 font-medium w-[20%]">修改时间</th>
                <th className="text-left px-3 py-2 font-medium w-[10%]">权限</th>
              </tr>
            </thead>
            <tbody>
              {/* Parent directory */}
              {currentPath !== '/' && (
                <tr
                  className="border-b hover:bg-accent/30 cursor-pointer"
                  onClick={() => {
                    const parent = currentPath.split('/').slice(0, -1).join('/')
                    onNavigate(parent || '/')
                  }}
                >
                  <td className="px-3 py-2 flex items-center gap-2">
                    <ArrowUp className="h-4 w-4 text-muted-foreground shrink-0" />
                    <span className="text-muted-foreground">..</span>
                  </td>
                  <td className="px-3 py-2 text-right text-muted-foreground">-</td>
                  <td className="px-3 py-2 text-muted-foreground">目录</td>
                  <td className="px-3 py-2 text-muted-foreground">-</td>
                  <td className="px-3 py-2 text-muted-foreground">-</td>
                </tr>
              )}

              {filteredEntries.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-8 text-center text-muted-foreground text-sm">
                    空目录
                  </td>
                </tr>
              )}

              {filteredEntries.map((entry) => (
                <DropdownMenu key={entry.filename}>
                  <DropdownMenuTrigger>
                    <tr
                      className="border-b hover:bg-accent/30 cursor-pointer"
                      onDoubleClick={() => handleDoubleClick(entry)}
                    >
                      <td className="px-3 py-2 flex items-center gap-2 overflow-hidden">
                        {entry.attrs.isDirectory ? (
                          <Folder className="h-4 w-4 text-amber-500 shrink-0" />
                        ) : (
                          <File className="h-4 w-4 text-blue-500 shrink-0" />
                        )}
                        <span className="truncate">{entry.filename}</span>
                      </td>
                      <td className="px-3 py-2 text-right text-muted-foreground text-xs">
                        {entry.attrs.isDirectory ? '-' : formatSize(entry.attrs.size)}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground text-xs">
                        {entry.attrs.isDirectory ? '目录' : entry.filename.split('.').pop()?.toUpperCase() || '文件'}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground text-xs">
                        {formatDate(entry.attrs.mtime)}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground text-xs font-mono">
                        {formatMode(entry.attrs.mode)}
                      </td>
                    </tr>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" side="right">
                    {!entry.attrs.isDirectory && (
                      <DropdownMenuItem onClick={() => onOpenFile(
                        currentPath === '/' ? `/${entry.filename}` : `${currentPath}/${entry.filename}`,
                        entry.filename
                      )}>
                        <Edit3 className="h-4 w-4 mr-2" /> 编辑
                      </DropdownMenuItem>
                    )}
                    {!entry.attrs.isDirectory && (
                      <DropdownMenuItem onClick={() =>
                        window.open(api.sftpDownloadUrl(connectionId,
                          currentPath === '/' ? `/${entry.filename}` : `${currentPath}/${entry.filename}`
                        ), '_blank')
                      }>
                        <Download className="h-4 w-4 mr-2" /> 下载
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onClick={() => handleRename(entry)}>
                      <Move className="h-4 w-4 mr-2" /> 重命名
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => {
                      const fullPath = currentPath === '/' ? `/${entry.filename}` : `${currentPath}/${entry.filename}`
                      navigator.clipboard.writeText(fullPath)
                      toast.success('路径已复制')
                    }}>
                      <Copy className="h-4 w-4 mr-2" /> 复制路径
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => handleDelete(entry)}
                    >
                      <Trash2 className="h-4 w-4 mr-2" /> 删除
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
