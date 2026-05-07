import { useEffect, useState, useCallback } from 'react'
import { api } from '../lib/api'
import { Loader, RefreshCw, AlertCircle } from 'lucide-react'
import type { ColumnInfo } from 'shared/types'

interface Props {
  connectionId: string
  database: string
  table: string
  dbType: string
}

export function TableDesigner({ connectionId, database, table, dbType }: Props) {
  const [columns, setColumns] = useState<ColumnInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [ddl, setDdl] = useState('')

  const loadStructure = useCallback(async () => {
    setLoading(true)
    setError('')
    setDdl('')
    setColumns([])
    try {
      const cols = await api.getColumns(connectionId, database, table)
      setColumns(cols)
      if (cols.length === 0) {
        setError('未找到该表的列信息，请确认表名是否正确')
      }
      if (dbType === 'mysql') {
        const result = await api.executeQuery(connectionId, `SHOW CREATE TABLE \`${database}\`.\`${table}\``)
        if (result.rows.length > 0) setDdl(result.rows[0][1])
      }
    } catch (e: any) {
      setError(e.message || '加载表结构失败')
    }
    setLoading(false)
  }, [connectionId, database, table, dbType])

  useEffect(() => { loadStructure() }, [loadStructure])

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-2">
        <Loader size={20} className="animate-spin text-gray-500" />
        <span className="text-sm text-gray-500">加载表结构中...</span>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3">
        <AlertCircle size={20} className="text-red-400" />
        <p className="text-sm text-red-400">{error}</p>
        <button onClick={loadStructure}
          className="flex items-center gap-1 px-3 py-1 text-xs bg-gray-700 hover:bg-gray-600 rounded transition-colors">
          <RefreshCw size={12} /> 重试
        </button>
      </div>
    )
  }

  return (
    <div className="h-full overflow-y-auto p-4">
      <h3 className="text-sm font-medium mb-3">表结构: {table}</h3>

      {ddl && (
        <div className="mb-4">
          <h4 className="text-xs text-gray-500 mb-1">CREATE TABLE</h4>
          <pre className="bg-gray-950 rounded p-3 text-xs font-mono text-gray-300 overflow-x-auto whitespace-pre-wrap">{ddl}</pre>
        </div>
      )}

      <h4 className="text-xs text-gray-500 mb-1">列 ({columns.length})</h4>
      <table className="w-full text-xs border-collapse">
        <thead>
          <tr className="bg-gray-800/50">
            <th className="px-3 py-2 text-left text-gray-400 border-b border-gray-700">名称</th>
            <th className="px-3 py-2 text-left text-gray-400 border-b border-gray-700">类型</th>
            <th className="px-3 py-2 text-left text-gray-400 border-b border-gray-700">可空</th>
            <th className="px-3 py-2 text-left text-gray-400 border-b border-gray-700">键</th>
            <th className="px-3 py-2 text-left text-gray-400 border-b border-gray-700">默认值</th>
            <th className="px-3 py-2 text-left text-gray-400 border-b border-gray-700">额外</th>
          </tr>
        </thead>
        <tbody>
          {columns.map(col => (
            <tr key={col.name} className="hover:bg-gray-800/30">
              <td className="px-3 py-1.5 border-b border-gray-800 font-medium">{col.name}</td>
              <td className="px-3 py-1.5 border-b border-gray-800 text-gray-400">{col.type}</td>
              <td className="px-3 py-1.5 border-b border-gray-800">{col.nullable ? <span className="text-green-400">YES</span> : 'NO'}</td>
              <td className="px-3 py-1.5 border-b border-gray-800">{col.key === 'PRI' ? <span className="text-yellow-500">PRI</span> : col.key}</td>
              <td className="px-3 py-1.5 border-b border-gray-800 text-gray-400 font-mono">{col.defaultValue ?? <span className="text-gray-600 italic">NULL</span>}</td>
              <td className="px-3 py-1.5 border-b border-gray-800 text-gray-400">{col.extra}</td>
            </tr>
          ))}
          {columns.length === 0 && (
            <tr>
              <td colSpan={6} className="px-3 py-4 text-center text-gray-500">暂无列信息</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
