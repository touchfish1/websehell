import { useState } from 'react'
import { api } from '../lib/api'
import { Save, Clock, Trash2 } from 'lucide-react'

interface Props {
  connectionId: string
  keyName: string
  data: { type: string; value: any; ttl: number }
  onUpdate: () => void
}

export function RedisValueEditor({ connectionId, keyName, data, onUpdate }: Props) {
  const [value, setValue] = useState(() => {
    if (data.type === 'string') return data.value || ''
    return JSON.stringify(data.value, null, 2) || ''
  })
  const [ttl, setTtl] = useState(data.ttl)
  const [saving, setSaving] = useState(false)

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
            <span className="flex items-center gap-1"><Clock size={10} />TTL: {data.ttl}s</span>
          </div>
        </div>
        <div className="flex gap-2">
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

      <textarea value={value} onChange={e => setValue(e.target.value)}
        className="flex-1 bg-gray-950 text-gray-200 font-mono text-sm p-3 rounded border border-gray-800 outline-none resize-none"
        spellCheck={false} />

      <div className="flex items-center gap-2 mt-2">
        <span className="text-xs text-gray-500">TTL (秒, -1=永不过期):</span>
        <input type="number" value={ttl} onChange={e => setTtl(parseInt(e.target.value) || -1)} min={-1}
          className="bg-gray-800 border border-gray-700 rounded px-2 py-1 text-xs w-20 focus:outline-none focus:border-blue-500" />
      </div>
    </div>
  )
}
