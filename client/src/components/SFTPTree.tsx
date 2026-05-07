import { useEffect, useState, useCallback } from 'react'
import { useSFTPStore } from '../stores/sftpStore'
import { api } from '../lib/api'
import { ChevronRight, ChevronDown, Folder, FolderOpen, File } from 'lucide-react'
import { cn } from '@/lib/utils'

interface TreeNode {
  name: string
  path: string
  isDirectory: boolean
  children?: TreeNode[]
}

interface SFTPTreeProps {
  connectionId: string
  onNavigate: (path: string) => void
  currentPath: string
}

export function SFTPTree({ connectionId, onNavigate, currentPath }: SFTPTreeProps) {
  const { dirCache, expandedDirs, toggleDir } = useSFTPStore()
  const [root, setRoot] = useState<TreeNode[]>([])

  useEffect(() => {
    api.sftpListDir(connectionId, '/').then(result => {
      setRoot(result.entries.filter(e => e.attrs.isDirectory).map(e => ({
        name: e.filename,
        path: `/${e.filename}`,
        isDirectory: true,
      })))
    }).catch(() => {})
  }, [connectionId])

  const handleToggle = useCallback(async (dirPath: string) => {
    await toggleDir(connectionId, dirPath)
  }, [connectionId, toggleDir])

  const handleClick = useCallback((dirPath: string) => {
    onNavigate(dirPath)
  }, [onNavigate])

  const renderChildren = (parentPath: string, depth: number): React.ReactNode => {
    if (!expandedDirs[parentPath]) return null
    const entries = dirCache[parentPath]
    if (!entries) return null

    const dirs = entries.filter(e => e.attrs.isDirectory)

    return dirs.map(entry => {
      const fullPath = parentPath === '/' ? `/${entry.filename}` : `${parentPath}/${entry.filename}`
      const expanded = expandedDirs[fullPath]
      const isSelected = currentPath === fullPath

      return (
        <div key={fullPath}>
          <div
            className={cn(
              'flex items-center gap-1 px-2 py-1 text-xs cursor-pointer rounded hover:bg-accent/50',
              isSelected && 'bg-accent text-accent-foreground'
            )}
            style={{ paddingLeft: `${12 + depth * 14}px` }}
          >
            <button
              className="h-4 w-4 flex items-center justify-center shrink-0"
              onClick={(e) => { e.stopPropagation(); handleToggle(fullPath) }}
            >
              {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            </button>
            <button
              className="flex items-center gap-1.5 flex-1 min-w-0 text-left"
              onClick={() => handleClick(fullPath)}
            >
              {expanded ? <FolderOpen className="h-3.5 w-3.5 text-amber-500 shrink-0" /> : <Folder className="h-3.5 w-3.5 text-amber-500 shrink-0" />}
              <span className="truncate">{entry.filename}</span>
            </button>
          </div>
          {renderChildren(fullPath, depth + 1)}
        </div>
      )
    })
  }

  return (
    <div className="py-1">
      {/* Root */}
      <div
        className={cn(
          'flex items-center gap-1 px-2 py-1 text-xs cursor-pointer rounded hover:bg-accent/50',
          currentPath === '/' && 'bg-accent text-accent-foreground'
        )}
      >
        <button
          className="h-4 w-4 flex items-center justify-center shrink-0"
          onClick={() => handleToggle('/')}
        >
          {expandedDirs['/'] ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        </button>
        <button
          className="flex items-center gap-1.5 flex-1 min-w-0 text-left"
          onClick={() => handleClick('/')}
        >
          {expandedDirs['/'] ? <FolderOpen className="h-3.5 w-3.5 text-amber-500 shrink-0" /> : <Folder className="h-3.5 w-3.5 text-amber-500 shrink-0" />}
          <span className="font-medium">/</span>
        </button>
      </div>
      {renderChildren('/', 1)}
    </div>
  )
}
