import { useState, useEffect } from 'react'
import { useSettingsStore } from '../stores/settingsStore'
import { api } from '../lib/api'
import { Trash2 } from 'lucide-react'
import type { SSHKey } from 'shared/types'

export function SettingsPage() {
  const settings = useSettingsStore()
  const [keys, setKeys] = useState<SSHKey[]>([])
  const [fontSize, setFontSize] = useState(settings.fontSize)
  const [keyName, setKeyName] = useState('')
  const [keyContent, setKeyContent] = useState('')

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
      </div>
    </div>
  )
}
