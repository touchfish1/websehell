import { useState } from 'react'
import { ChevronDown, ChevronRight, Plus, Copy, Trash2 } from 'lucide-react'
import { useSnippetStore } from '../stores/snippetStore'
import type { Snippet } from '../stores/snippetStore'
import { Button } from './ui/button'
import { Input } from './ui/input'

interface CommandSnippetsProps {
  onSendCommand: (command: string) => void
}

export function CommandSnippets({ onSendCommand }: CommandSnippetsProps) {
  const snippets = useSnippetStore(s => s.snippets)
  const addSnippet = useSnippetStore(s => s.addSnippet)
  const removeSnippet = useSnippetStore(s => s.removeSnippet)

  const [expanded, setExpanded] = useState(false)
  const [showAddForm, setShowAddForm] = useState(false)
  const [newName, setNewName] = useState('')
  const [newCommand, setNewCommand] = useState('')
  const [newGroup, setNewGroup] = useState('')

  // Group snippets by group name
  const grouped = snippets.reduce<Record<string, Snippet[]>>((acc, s) => {
    const g = s.group || 'default'
    if (!acc[g]) acc[g] = []
    acc[g].push(s)
    return acc
  }, {})

  const handleAdd = () => {
    if (!newName.trim() || !newCommand.trim()) return
    addSnippet({
      name: newName.trim(),
      command: newCommand.trim(),
      group: newGroup.trim() || 'default',
    })
    setNewName('')
    setNewCommand('')
    setNewGroup('')
    setShowAddForm(false)
  }

  return (
    <div className="border-t">
      {/* Header */}
      <div
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors cursor-pointer"
      >
        {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        <span>命令片段</span>
        <span className="text-xs text-muted-foreground/50">({snippets.length})</span>
        <div className="ml-auto" onClick={e => e.stopPropagation()}>
          <Button
            variant="ghost" size="icon" className="h-6 w-6"
            onClick={() => setShowAddForm(a => !a)}
            title="添加片段"
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Add form */}
      {showAddForm && (
        <div className="px-3 pb-2 space-y-2 border-b">
          <Input value={newName} onChange={e => setNewName(e.target.value)} placeholder="名称" className="h-7 text-xs" />
          <Input value={newCommand} onChange={e => setNewCommand(e.target.value)} placeholder="命令" className="h-7 text-xs font-mono" />
          <Input value={newGroup} onChange={e => setNewGroup(e.target.value)} placeholder="分组 (默认: default)" className="h-7 text-xs" />
          <Button onClick={handleAdd} disabled={!newName.trim() || !newCommand.trim()} className="w-full h-7 text-xs">
            添加
          </Button>
        </div>
      )}

      {/* Snippet list */}
      {expanded && (
        <div className="max-h-48 overflow-y-auto">
          {Object.keys(grouped).length === 0 ? (
            <div className="px-3 py-3 text-xs text-muted-foreground/50 text-center">
              暂无命令片段
            </div>
          ) : (
            Object.entries(grouped).map(([group, items]) => (
              <div key={group}>
                <div className="px-3 py-1.5 text-xs text-muted-foreground font-medium">
                  {group}
                </div>
                {items.map(snippet => (
                  <div
                    key={snippet.id}
                    className="flex items-start gap-2 px-3 py-1.5 hover:bg-accent/30 group"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="text-xs text-foreground truncate">
                        {snippet.name}
                      </div>
                      <div className="text-xs text-muted-foreground font-mono truncate">
                        {snippet.command}
                      </div>
                    </div>
                    <div className="flex gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => onSendCommand(snippet.command)}
                        className="p-1 text-muted-foreground hover:text-green-500 transition-colors"
                        title="发送命令"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() => removeSnippet(snippet.id)}
                        className="p-1 text-muted-foreground hover:text-destructive transition-colors"
                        title="删除"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}
