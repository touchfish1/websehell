import { useState } from 'react'
import { ChevronDown, ChevronRight, Plus, Copy, Trash2 } from 'lucide-react'
import { useSnippetStore } from '../stores/snippetStore'
import type { Snippet } from '../stores/snippetStore'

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
    <div className="border-t border-gray-800">
      {/* Header */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-400 hover:text-gray-200 hover:bg-gray-800/50 transition-colors"
      >
        {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <span>命令片段</span>
        <span className="text-xs text-gray-600">({snippets.length})</span>
        <div className="ml-auto">
          <button
            onClick={(e) => {
              e.stopPropagation()
              setShowAddForm(!showAddForm)
            }}
            className="p-1 text-gray-500 hover:text-gray-200 transition-colors"
            title="添加片段"
          >
            <Plus size={14} />
          </button>
        </div>
      </button>

      {/* Add form */}
      {showAddForm && (
        <div className="px-3 pb-2 space-y-2 border-b border-gray-800">
          <input
            value={newName}
            onChange={e => setNewName(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-xs focus:outline-none focus:border-blue-500"
            placeholder="名称"
          />
          <input
            value={newCommand}
            onChange={e => setNewCommand(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-xs font-mono focus:outline-none focus:border-blue-500"
            placeholder="命令"
          />
          <input
            value={newGroup}
            onChange={e => setNewGroup(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-xs focus:outline-none focus:border-blue-500"
            placeholder="分组 (默认: default)"
          />
          <button
            onClick={handleAdd}
            disabled={!newName.trim() || !newCommand.trim()}
            className="w-full px-3 py-1.5 bg-blue-600 hover:bg-blue-500 rounded text-xs disabled:opacity-50 transition-colors"
          >
            添加
          </button>
        </div>
      )}

      {/* Snippet list */}
      {expanded && (
        <div className="max-h-48 overflow-y-auto">
          {Object.keys(grouped).length === 0 ? (
            <div className="px-3 py-3 text-xs text-gray-600 text-center">
              暂无命令片段
            </div>
          ) : (
            Object.entries(grouped).map(([group, items]) => (
              <div key={group}>
                <div className="px-3 py-1.5 text-xs text-gray-500 font-medium">
                  {group}
                </div>
                {items.map(snippet => (
                  <div
                    key={snippet.id}
                    className="flex items-start gap-2 px-3 py-1.5 hover:bg-gray-800/30 group"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="text-xs text-gray-300 truncate">
                        {snippet.name}
                      </div>
                      <div className="text-xs text-gray-500 font-mono truncate">
                        {snippet.command}
                      </div>
                    </div>
                    <div className="flex gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => onSendCommand(snippet.command)}
                        className="p-1 text-gray-500 hover:text-green-400 transition-colors"
                        title="发送命令"
                      >
                        <Copy size={12} />
                      </button>
                      <button
                        onClick={() => removeSnippet(snippet.id)}
                        className="p-1 text-gray-500 hover:text-red-400 transition-colors"
                        title="删除"
                      >
                        <Trash2 size={12} />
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
