import { useState, useEffect, useRef } from 'react'
import { useSettingsStore } from '../stores/settingsStore'
import { useSnippetStore } from '../stores/snippetStore'
import { api } from '../lib/api'
import { Trash2, Download, Upload } from 'lucide-react'
import type { SSHKey } from 'shared/types'
import { useConnectionStore } from '../stores/connectionStore'
import { TERMINAL_THEMES } from '../lib/themes'

export function SettingsPage() {
  const settings = useSettingsStore()
  const fetchConnections = useConnectionStore(s => s.fetchConnections)
  const [keys, setKeys] = useState<SSHKey[]>([])
  const [fontSize, setFontSize] = useState(settings.fontSize)
  const [keyName, setKeyName] = useState('')
  const [keyContent, setKeyContent] = useState('')
  const snippets = useSnippetStore(s => s.snippets)
  const addSnippet = useSnippetStore(s => s.addSnippet)
  const removeSnippet = useSnippetStore(s => s.removeSnippet)
  const [snippetName, setSnippetName] = useState('')
  const [snippetCommand, setSnippetCommand] = useState('')

  useEffect(() => {
    api.getKeys().then(setKeys).catch(() => {})
  }, [])

  const handleThemeToggle = () => {
    settings.update({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
  }

  const handleFontSizeChange = async (size: number) => {
    setFontSize(size)
    await settings.update({ fontSize: size })
  }

  const handleAddKey = async () => {
    if (!keyName || !keyContent) return
    const key = await api.createKey({ name: keyName, privateKey: keyContent })
    setKeys([...keys, key])
    setKeyName('')
    setKeyContent('')
  }

  const handleDeleteKey = async (id: string) => {
    await api.deleteKey(id)
    setKeys(keys.filter(k => k.id !== id))
  }

  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleExport = async () => {
    try {
      const data = await api.exportConnections()
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `connections-${new Date().toISOString().slice(0, 10)}.json`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (e) {
      console.error('Export failed', e)
    }
  }

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const data = JSON.parse(text)
      await api.importConnections(data)
      fetchConnections()
    } catch (e) {
      console.error('Import failed', e)
    }
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  return (
    <div className="flex-1 p-6 overflow-y-auto">
      <div className="max-w-xl mx-auto space-y-6">
        <h2 className="text-lg font-semibold">设置</h2>

        {/* Theme */}
        <section className="bg-gray-900 rounded-lg border border-gray-800 p-4">
          <h3 className="text-sm font-medium mb-3">主题</h3>
          <button
            onClick={handleThemeToggle}
            className="px-4 py-2 bg-gray-800 hover:bg-gray-700 rounded text-sm transition-colors"
          >
            {settings.theme === 'dark' ? '暗色主题' : '亮色主题'}
          </button>
        </section>

        {/* Font */}
        <section className="bg-gray-900 rounded-lg border border-gray-800 p-4">
          <h3 className="text-sm font-medium mb-3">字体大小</h3>
          <input
            type="range"
            min={10}
            max={24}
            value={fontSize}
            onChange={e => handleFontSizeChange(parseInt(e.target.value))}
            className="w-full"
          />
          <p className="text-xs text-gray-500 mt-1">{fontSize}px</p>
        </section>

        {/* Terminal Theme */}
        <section className="bg-gray-900 rounded-lg border border-gray-800 p-4">
          <h3 className="text-sm font-medium mb-3">终端主题</h3>
          <select
            value={settings.terminalTheme || 'github-dark'}
            onChange={e => settings.update({ terminalTheme: e.target.value })}
            className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
          >
            {TERMINAL_THEMES.map(t => (
              <option key={t.name} value={t.name}>{t.label}</option>
            ))}
          </select>
        </section>

        {/* Command Snippets */}
        <section className="bg-gray-900 rounded-lg border border-gray-800 p-4">
          <h3 className="text-sm font-medium mb-3">命令片段</h3>

          {snippets.length > 0 && (
            <div className="space-y-2 mb-4">
              {snippets.map(snippet => (
                <div key={snippet.id} className="flex items-center justify-between bg-gray-800 rounded px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm truncate">{snippet.name}</div>
                    <div className="text-xs text-gray-500 font-mono truncate">{snippet.command}</div>
                  </div>
                  <button
                    onClick={() => removeSnippet(snippet.id)}
                    className="p-1 text-gray-500 hover:text-red-400 transition-colors shrink-0 ml-2"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2">
            <input
              value={snippetName}
              onChange={e => setSnippetName(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
              placeholder="片段名称"
            />
            <input
              value={snippetCommand}
              onChange={e => setSnippetCommand(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm font-mono focus:outline-none focus:border-blue-500"
              placeholder="命令内容"
            />
            <button
              onClick={() => {
                if (!snippetName.trim() || !snippetCommand.trim()) return
                addSnippet({ name: snippetName.trim(), command: snippetCommand.trim(), group: 'default' })
                setSnippetName('')
                setSnippetCommand('')
              }}
              disabled={!snippetName.trim() || !snippetCommand.trim()}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded text-sm disabled:opacity-50 transition-colors"
            >
              添加片段
            </button>
          </div>
        </section>

        {/* SSH Keys */}
        <section className="bg-gray-900 rounded-lg border border-gray-800 p-4">
          <h3 className="text-sm font-medium mb-3">SSH 密钥</h3>

          {keys.length > 0 && (
            <div className="space-y-2 mb-4">
              {keys.map(key => (
                <div key={key.id} className="flex items-center justify-between bg-gray-800 rounded px-3 py-2">
                  <span className="text-sm">{key.name}</span>
                  <button
                    onClick={() => handleDeleteKey(key.id)}
                    className="p-1 text-gray-500 hover:text-red-400 transition-colors"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2">
            <input
              value={keyName}
              onChange={e => setKeyName(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
              placeholder="密钥名称"
            />
            <textarea
              value={keyContent}
              onChange={e => setKeyContent(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm font-mono focus:outline-none focus:border-blue-500"
              rows={4}
              placeholder="粘贴 SSH 私钥内容 (以 -----BEGIN... 开头)"
            />
            <button
              onClick={handleAddKey}
              disabled={!keyName || !keyContent}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded text-sm disabled:opacity-50 transition-colors"
            >
              导入密钥
            </button>
          </div>
        </section>

        {/* Data Management */}
        <section className="bg-gray-900 rounded-lg border border-gray-800 p-4">
          <h3 className="text-sm font-medium mb-3">数据管理</h3>
          <div className="flex gap-3">
            <button
              onClick={handleExport}
              className="flex items-center gap-2 px-4 py-2 bg-gray-800 hover:bg-gray-700 rounded text-sm transition-colors"
            >
              <Download size={14} />
              导出连接
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-2 px-4 py-2 bg-gray-800 hover:bg-gray-700 rounded text-sm transition-colors"
            >
              <Upload size={14} />
              导入连接
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={handleImport}
              className="hidden"
            />
          </div>
        </section>
      </div>
    </div>
  )
}
