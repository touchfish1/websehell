import { useState } from 'react'
import { api } from '../lib/api'
import { Save, Clock, Trash2, FileDigit } from 'lucide-react'

interface Props {
  connectionId: string
  keyName: string
  data: { type: string; value: any; ttl: number }
  onUpdate: () => void
}

function formatDisplayValue(data: { type: string; value: any; ttl: number }): { display: string; encoding: string | null; hex: string | null; decoded: string | null } {
  const val = data.value

  // Check if value has encoding metadata (binary/JDK)
  if (val && typeof val === 'object' && val._encoding) {
    const hex = val.hex || null
    const decoded = val.decoded || null
    const encoding = val._encoding

    if (decoded) {
      return { display: decoded, encoding, hex, decoded }
    }
    if (hex) {
      // Format hex with spaces for readability
      const spaced = hex.replace(/(.{2})/g, '$1 ').trim()
      return { display: spaced, encoding, hex, decoded: null }
    }
  }

  if (data.type === 'string') {
    return { display: val || '', encoding: null, hex: null, decoded: null }
  }

  try {
    return { display: JSON.stringify(val, null, 2), encoding: null, hex: null, decoded: null }
  } catch {
    return { display: String(val), encoding: null, hex: null, decoded: null }
  }
}

export function RedisValueEditor({ connectionId, keyName, data, onUpdate }: Props) {
  const fmt = formatDisplayValue(data)
  const [value, setValue] = useState(fmt.display)
  const [showHex, setShowHex] = useState(false)
  const [ttl, setTtl] = useState(data.ttl)
  const [saving, setSaving] = useState(false)

  const hasEncoding = fmt.encoding !== null
  const currentDisplay = showHex && fmt.hex ? fmt.hex.replace(/(.{2})/g, '$1 ').trim() : value

  const handleSave = async () => {
    setSaving(true)
    try {
      if (data.type === 'string') {
        await api.redisSetKey(connectionId, keyName, value, ttl > 0 ? ttl : undefined)
      }
      onUpdate()
    } catch (e) { console.error(e) }
    setSaving(false)
  }

  const handleDelete = async () => {
    if (!confirm(`确定删除键 "${keyName}"？`)) return
    await api.redisDeleteKey(connectionId, keyName)
    onUpdate()
  }

  return (
    <div className="h-full flex flex-col p-4">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="text-sm font-mono font-medium">{keyName}</h3>
          <div className="flex gap-2 text-xs text-gray-500 mt-1">
            <span className="bg-gray-800 px-2 py-0.5 rounded">{data.type}</span>
            {fmt.encoding && (
              <span className={`px-2 py-0.5 rounded font-mono ${
                fmt.encoding === 'jdk' ? 'bg-yellow-900/50 text-yellow-400' : 'bg-red-900/50 text-red-400'
              }`}>
                {fmt.encoding === 'jdk' ? 'JDK' : 'BINARY'}
              </span>
            )}
            <span className="flex items-center gap-1"><Clock size={10} />TTL: {data.ttl}s</span>
          </div>
        </div>
        <div className="flex gap-2">
          {hasEncoding && fmt.hex && (
            <button onClick={() => setShowHex(!showHex)}
              className="flex items-center gap-1 px-3 py-1.5 text-xs bg-gray-700 hover:bg-gray-600 rounded">
              <FileDigit size={12} /> {showHex ? '文本' : 'Hex'}
            </button>
          )}
          <button onClick={handleSave} disabled={saving}
            className="flex items-center gap-1 px-3 py-1.5 text-xs bg-blue-600 hover:bg-blue-500 rounded disabled:opacity-50">
            <Save size={12} /> 保存
          </button>
          <button onClick={handleDelete}
            className="flex items-center gap-1 px-3 py-1.5 text-xs bg-red-800 hover:bg-red-700 rounded">
            <Trash2 size={12} /> 删除
          </button>
        </div>
      </div>

      {fmt.encoding === 'jdk' && fmt.decoded && !showHex && (
        <div className="mb-2 px-3 py-1.5 text-xs bg-yellow-900/20 border border-yellow-900/30 rounded text-yellow-300">
          JDK 序列化 · 已提取字符串内容。切换到 Hex 查看原始字节。
        </div>
      )}

      {fmt.encoding === 'binary' && !showHex && (
        <div className="mb-2 px-3 py-1.5 text-xs bg-red-900/20 border border-red-900/30 rounded text-red-300">
          二进制数据 · 无法以文本显示。请切换到 Hex 查看。
        </div>
      )}

      <textarea
        key={showHex ? 'hex' : 'text'}
        value={currentDisplay}
        onChange={e => {
          if (!showHex) setValue(e.target.value)
        }}
        readOnly={showHex || (hasEncoding && !showHex && fmt.encoding === 'binary')}
        className="flex-1 bg-gray-950 text-gray-200 font-mono text-sm p-3 rounded border border-gray-800 outline-none resize-none"
        spellCheck={false}
      />

      <div className="flex items-center gap-2 mt-2">
        <span className="text-xs text-gray-500">TTL (秒, -1=永不过期):</span>
        <input type="number" value={ttl} onChange={e => setTtl(parseInt(e.target.value) || -1)} min={-1}
          className="bg-gray-800 border border-gray-700 rounded px-2 py-1 text-xs w-20 focus:outline-none focus:border-blue-500" />
      </div>
    </div>
  )
}
