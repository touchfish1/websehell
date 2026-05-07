import { useState, useEffect, useRef } from 'react'
import { api } from '../lib/api'
import { Loader, Save, X, File } from 'lucide-react'
import { Button } from './ui/button'
import { toast } from 'sonner'

interface SFTPEditorProps {
  connectionId: string
  filePath: string
  filename: string
  onClose: () => void
}

const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.ico', '.webp',
  '.zip', '.tar', '.gz', '.bz2', '.7z', '.rar',
  '.pdf', '.doc', '.docx', '.xls', '.xlsx',
  '.mp3', '.mp4', '.avi', '.mov', '.mkv',
  '.woff', '.woff2', '.ttf', '.eot',
  '.o', '.a', '.so', '.dll', '.dylib',
  '.pyc', '.class',
])

export function SFTPEditor({ connectionId, filePath, filename, onClose }: SFTPEditorProps) {
  const [content, setContent] = useState('')
  const [originalContent, setOriginalContent] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [isBinary, setIsBinary] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const ext = '.' + filename.split('.').pop()?.toLowerCase()
  const maxSize = 1024 * 1024 // 1MB

  useEffect(() => {
    loadFile()
  }, [filePath])

  const loadFile = async () => {
    setLoading(true)
    try {
      const ext = '.' + filename.split('.').pop()?.toLowerCase()
      if (BINARY_EXTENSIONS.has(ext)) {
        setIsBinary(true)
        setLoading(false)
        return
      }

      const result = await api.sftpReadFile(connectionId, filePath)
      if (result.isBinary) {
        setIsBinary(true)
      } else {
        setIsBinary(false)
        if (result.size > maxSize) {
          toast.error('文件超过 1MB，请在编辑器中下载查看')
          onClose()
          return
        }
        setContent(result.content)
        setOriginalContent(result.content)
      }
    } catch (err: any) {
      toast.error('读取文件失败: ' + err.message)
    }
    setLoading(false)
  }

  const handleSave = async () => {
    if (content === originalContent) return
    setSaving(true)
    try {
      await api.sftpWriteFile(connectionId, filePath, content)
      setOriginalContent(content)
      toast.success('保存成功')
    } catch (err: any) {
      toast.error('保存失败: ' + err.message)
    }
    setSaving(false)
  }

  const isDirty = content !== originalContent

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loader className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (isBinary) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
        <File className="h-12 w-12" />
        <p>二进制文件无法编辑</p>
        <a
          href={api.sftpDownloadUrl(connectionId, filePath)}
          download={filename}
          className="text-primary underline"
        >
          下载文件
        </a>
      </div>
    )
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b bg-muted/30 text-xs text-muted-foreground">
        <File className="h-3.5 w-3.5 shrink-0" />
        <span className="font-medium text-foreground">{filename}</span>
        <span className="text-muted-foreground/50">{filePath}</span>
        <div className="flex-1" />
        {isDirty && <span className="text-amber-500 text-xs">已修改</span>}
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          onClick={handleSave}
          disabled={!isDirty || saving}
        >
          {saving ? <Loader className="h-3 w-3 animate-spin mr-1" /> : <Save className="h-3 w-3 mr-1" />}
          保存
        </Button>
        <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={onClose}>
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>

      {/* Editor */}
      <textarea
        ref={textareaRef}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        className="flex-1 w-full resize-none bg-background text-foreground font-mono text-sm p-4 outline-none border-none"
        spellCheck={false}
      />
    </div>
  )
}
