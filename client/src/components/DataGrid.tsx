import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { Loader, ChevronLeft, ChevronRight } from 'lucide-react'

interface Props {
  connectionId: string
  database: string
  table: string
}

export function DataGrid({ connectionId, database, table }: Props) {
  const [columns, setColumns] = useState<string[]>([])
  const [rows, setRows] = useState<any[][]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const pageSize = 50

  useEffect(() => {
    setPage(1)
  }, [database, table])

  useEffect(() => {
    loadData()
  }, [connectionId, database, table, page])

  const loadData = async () => {
    setLoading(true)
    try {
      const data = await api.getTableData(connectionId, database, table, page, pageSize)
      setColumns(data.columns)
      setRows(data.rows)
      setTotal(data.total)
    } catch (err) {
      console.error('Failed to load table data', err)
    }
    setLoading(false)
  }

  const totalPages = Math.ceil(total / pageSize)

  const exportData = async (format: 'csv' | 'json') => {
    try {
      const sql = `SELECT * FROM \`${database}\`.\`${table}\``
      const result = await api.exportData(connectionId, sql, format, database)
      const blob = new Blob(
        [format === 'csv' ? result : JSON.stringify(result, null, 2)],
        { type: format === 'csv' ? 'text/csv' : 'application/json' }
      )
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${table}.${format}`
      a.click()
      URL.revokeObjectURL(url)
    } catch (e) { console.error('Export failed', e) }
  }

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between px-3 py-1.5 text-xs text-gray-500 border-b border-gray-800 bg-gray-900/30">
        <span>表: {table} · 共 {total} 行</span>
        <div className="flex items-center gap-1">
          <button onClick={() => exportData('csv')}
            className="px-2 py-0.5 text-xs bg-gray-700 hover:bg-gray-600 rounded transition-colors">CSV</button>
          <button onClick={() => exportData('json')}
            className="px-2 py-0.5 text-xs bg-gray-700 hover:bg-gray-600 rounded transition-colors">JSON</button>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1}
            className="p-1 hover:bg-gray-700 rounded disabled:opacity-30">
            <ChevronLeft size={14} />
          </button>
          <span>第 {page} / {totalPages || 1} 页</span>
          <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages}
            className="p-1 hover:bg-gray-700 rounded disabled:opacity-30">
            <ChevronRight size={14} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        {loading ? (
          <div className="flex items-center justify-center h-full">
            <Loader size={20} className="animate-spin text-gray-500" />
          </div>
        ) : columns.length === 0 ? (
          <div className="flex items-center justify-center h-full text-gray-500 text-sm">
            表为空
          </div>
        ) : (
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-gray-800 sticky top-0 z-10">
                <th className="px-3 py-2 text-left text-gray-400 font-medium border-b border-gray-700 whitespace-nowrap">#</th>
                {columns.map(col => (
                  <th key={col} className="px-3 py-2 text-left text-gray-400 font-medium border-b border-gray-700 whitespace-nowrap">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, ri) => (
                <tr key={ri} className="hover:bg-gray-800/30 transition-colors">
                  <td className="px-3 py-1.5 text-gray-600 border-b border-gray-800 whitespace-nowrap">
                    {(page - 1) * pageSize + ri + 1}
                  </td>
                  {row.map((cell: any, ci: number) => (
                    <td key={ci} className="px-3 py-1.5 text-gray-300 border-b border-gray-800 whitespace-nowrap max-w-xs truncate">
                      {cell === null ? <span className="text-gray-600 italic">NULL</span> : String(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
