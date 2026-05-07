import { useState, useCallback, useEffect } from 'react'
import { api } from '../lib/api'
import { RedisValueEditor } from './RedisValueEditor'
import { Search, Loader, Trash2, Database, Info, Terminal } from 'lucide-react'

interface Props { connectionId: string }

export function RedisExplorer({ connectionId }: Props) {
  const [pattern, setPattern] = useState('*')
  const [keys, setKeys] = useState<string[]>([])
  const [cursor, setCursor] = useState('0')
  const [loading, setLoading] = useState(false)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [keyData, setKeyData] = useState<any>(null)
  const [loadingKey, setLoadingKey] = useState(false)
  const [view, setView] = useState<'browse' | 'info' | 'console'>('browse')
  const [serverInfo, setServerInfo] = useState<Record<string, string> | null>(null)
  const [consoleCmd, setConsoleCmd] = useState('')
  const [consoleResult, setConsoleResult] = useState('')
  const [consoleRunning, setConsoleRunning] = useState(false)

  const scan = useCallback(async (reset = false) => {
    setLoading(true)
    const c = reset ? '0' : cursor
    if (reset) setKeys([])
    try {
      const result = await api.redisScanKeys(connectionId, pattern, c)
      setKeys(prev => reset ? result.keys : [...prev, ...result.keys])
      setCursor(result.cursor)
    } catch (e) { console.error(e) }
    setLoading(false)
  }, [connectionId, pattern, cursor])

  const loadKey = async (key: string) => {
    setSelectedKey(key); setLoadingKey(true)
    try {
      const data = await api.redisGetKey(connectionId, key)
      setKeyData(data)
    } catch (e) { console.error(e) }
    setLoadingKey(false)
  }

  const deleteKey = async (key: string) => {
    await api.redisDeleteKey(connectionId, key)
    setKeys(keys.filter(k => k !== key))
    if (selectedKey === key) { setSelectedKey(null); setKeyData(null) }
  }

  const loadInfo = async () => {
    try {
      const info = await api.redisInfo(connectionId)
      setServerInfo(info); setView('info')
    } catch (e) { console.error(e) }
  }

  const runCommand = async () => {
    if (!consoleCmd.trim()) return
    setConsoleRunning(true); setConsoleResult('')
    try {
      const parts = consoleCmd.trim().split(/\s+/)
      const cmd = parts[0].toLowerCase()
      const args = parts.slice(1)
      const res = await api.redisCommand(connectionId, cmd, args)
      setConsoleResult(JSON.stringify(res, null, 2))
    } catch (err: any) { setConsoleResult(String(err)) }
    setConsoleRunning(false)
  }

  useEffect(() => { scan(true) }, [])

  return (
    <div className="flex h-full">
      <div className="w-72 border-r border-gray-800 flex flex-col">
        <div className="p-2 border-b border-gray-800">
          <div className="flex items-center gap-1 bg-gray-800 rounded px-2 py-1">
            <Search size={12} className="text-gray-500" />
            <input value={pattern} onChange={e => setPattern(e.target.value)}
              className="bg-transparent text-xs w-full outline-none" placeholder="key pattern: *"
              onKeyDown={e => e.key === 'Enter' && scan(true)} />
          </div>
          <div className="flex gap-1 mt-2">
            <button onClick={() => scan(true)} className="flex-1 px-2 py-1 text-xs bg-blue-600 hover:bg-blue-500 rounded">搜索</button>
            <button onClick={loadInfo} className="px-2 py-1 text-xs bg-gray-700 hover:bg-gray-600 rounded" title="服务器信息"><Info size={12} /></button>
            <button onClick={() => setView('console')} className="px-2 py-1 text-xs bg-gray-700 hover:bg-gray-600 rounded" title="控制台"><Terminal size={12} /></button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {loading && keys.length === 0 && <div className="text-center py-4"><Loader size={16} className="animate-spin mx-auto text-gray-500" /></div>}
          {keys.map(key => (
            <div key={key} onClick={() => loadKey(key)}
              className={`flex items-center justify-between px-3 py-1.5 text-xs cursor-pointer hover:bg-gray-800 ${selectedKey === key ? 'bg-gray-800 text-blue-400' : 'text-gray-300'}`}>
              <span className="truncate flex-1"><Database size={10} className="inline mr-1 text-amber-400" />{key}</span>
              <button onClick={e => { e.stopPropagation(); deleteKey(key) }}
                className="p-0.5 text-gray-500 hover:text-red-400 opacity-0 hover:opacity-100"><Trash2 size={10} /></button>
            </div>
          ))}
          {cursor !== '0' && (
            <button onClick={() => scan()} disabled={loading}
              className="w-full py-2 text-xs text-blue-400 hover:bg-gray-800">加载更多...</button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-hidden">
        {view === 'info' && serverInfo ? (
          <div className="p-4 overflow-y-auto h-full">
            <h3 className="text-sm font-medium mb-3">Redis 服务器信息</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
              {Object.entries(serverInfo).slice(0, 50).map(([k, v]) => (
                <div key={k} className="flex justify-between border-b border-gray-800 py-1">
                  <span className="text-gray-500">{k}</span>
                  <span className="text-gray-300 truncate ml-2">{v}</span>
                </div>
              ))}
            </div>
          </div>
        ) : view === 'console' ? (
          <div className="p-4 flex flex-col h-full">
            <h3 className="text-sm font-medium mb-2">Redis 命令行</h3>
            <div className="flex gap-2 mb-2">
              <input value={consoleCmd} onChange={e => setConsoleCmd(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && runCommand()}
                className="flex-1 bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm font-mono focus:outline-none focus:border-blue-500"
                placeholder="GET mykey" />
              <button onClick={runCommand} disabled={consoleRunning}
                className="px-3 py-2 text-xs bg-green-700 hover:bg-green-600 rounded disabled:opacity-50">
                {consoleRunning ? <Loader size={12} className="animate-spin" /> : '运行'}
              </button>
            </div>
            <pre className="flex-1 bg-gray-950 rounded p-3 text-xs font-mono text-gray-300 overflow-auto">{consoleResult || '等待命令...'}</pre>
          </div>
        ) : selectedKey && keyData ? (
          <RedisValueEditor connectionId={connectionId} keyName={selectedKey} data={keyData} onUpdate={() => loadKey(selectedKey)} />
        ) : (
          <div className="flex items-center justify-center h-full text-gray-500 text-sm">选择一个键查看或编辑值</div>
        )}
      </div>
    </div>
  )
}
