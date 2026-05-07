import { useState, useRef, useEffect, useMemo, useCallback } from 'react'
import CodeMirror from '@uiw/react-codemirror'
import { sql as cmSql, MySQL } from '@codemirror/lang-sql'
import { oneDark } from '@codemirror/theme-one-dark'
import { autocompletion } from '@codemirror/autocomplete'
import { keymap } from '@codemirror/view'
import { api } from '../lib/api'
import { Play, Loader, Wand2, ChevronLeft, ChevronRight } from 'lucide-react'
import type { QueryResult, ColumnInfo, TableInfo } from 'shared/types'

interface Props {
  connectionId: string
  database?: string | null
  table?: string | null
}

function hasExplicitLimit(sql: string): boolean {
  // Remove string/identifier contents before checking for LIMIT keyword
  const cleaned = sql.replace(/['"`][^'"`]*['"`]/g, '')
  return /\bLIMIT\b/i.test(cleaned)
}

function formatSQL(s: string): string {
  const allKeywords = [
    'SELECT', 'FROM', 'WHERE', 'LEFT JOIN', 'RIGHT JOIN', 'INNER JOIN', 'CROSS JOIN', 'JOIN',
    'ON', 'AND', 'OR', 'INSERT INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE FROM', 'DELETE',
    'GROUP BY', 'ORDER BY', 'HAVING', 'LIMIT', 'OFFSET', 'AS', 'IN', 'NOT', 'NULL',
    'IS', 'LIKE', 'BETWEEN', 'EXISTS', 'DISTINCT', 'COUNT', 'SUM', 'AVG', 'MIN', 'MAX',
    'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'ASC', 'DESC', 'UNION', 'ALL',
    'PRIMARY KEY', 'FOREIGN KEY', 'REFERENCES', 'DEFAULT', 'UNIQUE', 'CHECK', 'INDEX',
    'OUTER', 'INNER', 'LEFT', 'RIGHT', 'FULL', 'NATURAL', 'USING',
  ]
  const sorted = [...allKeywords].sort((a, b) => b.length - a.length)
  for (const kw of sorted) {
    s = s.replace(new RegExp(`\\b${kw.replace(/ /g, '\\s+')}\\b`, 'gi'), kw)
  }
  s = s
    .replace(/\s+(WHERE)\s+/g, '\nWHERE ')
    .replace(/\s+(LEFT\s+JOIN|RIGHT\s+JOIN|INNER\s+JOIN|CROSS\s+JOIN|JOIN)\s+/g, '\n$1 ')
    .replace(/\s+(GROUP\s+BY)\s+/g, '\nGROUP BY ')
    .replace(/\s+(ORDER\s+BY)\s+/g, '\nORDER BY ')
    .replace(/\s+(HAVING)\s+/g, '\nHAVING ')
    .replace(/\s+(LIMIT)\s+/g, '\nLIMIT ')
    .replace(/\s+(UNION)\s+/g, '\nUNION ')
    .replace(/\s+(ON)\s+/g, '\n  ON ')
    .replace(/\s+(AND)\s+/g, '\n  AND ')
    .replace(/\s+(OR)\s+/g, '\n  OR ')
    .replace(/\s+(VALUES)\s+/g, '\nVALUES ')
    .replace(/\s+(SET)\s+/g, '\nSET ')
  return s.trim()
}

export function SQLEditor({ connectionId, database: ctxDatabase, table: ctxTable }: Props) {
  const [sql, setSql] = useState('SELECT * FROM ')
  const [result, setResult] = useState<QueryResult | null>(null)
  const [error, setError] = useState('')
  const [running, setRunning] = useState(false)
  const [database, setDatabase] = useState('')

  // Pagination
  const [pageSize, setPageSize] = useState(100)
  const [currentPage, setCurrentPage] = useState(1)
  const [totalRows, setTotalRows] = useState<number | null>(null)
  const baseSqlRef = useRef('') // original SQL before auto-adding LIMIT
  const pageSizeRef = useRef(100)
  pageSizeRef.current = pageSize

  // Schema map for CodeMirror auto-completion
  const [schemaMap, setSchemaMap] = useState<Record<string, string[]>>({})

  const sqlRef = useRef(sql)
  sqlRef.current = sql
  const runFnRef = useRef<() => void>(() => {})
  const formatFnRef = useRef<() => void>(() => {})

  // Auto-populate when context changes
  useEffect(() => {
    if (ctxTable && ctxDatabase) {
      setSql(`SELECT * FROM \`${ctxDatabase}\`.\`${ctxTable}\``)
      setDatabase(ctxDatabase)
    } else if (ctxDatabase) {
      setSql(`SELECT * FROM \`${ctxDatabase}\`.`)
      setDatabase(ctxDatabase)
    }
  }, [ctxDatabase, ctxTable])

  // Fetch schema for auto-completion
  useEffect(() => {
    if (!connectionId || !database) { setSchemaMap({}); return }
    let cancelled = false
    api.getTables(connectionId, database).then(async (tables) => {
      if (cancelled) return
      const map: Record<string, string[]> = {}
      const batch = tables.map(async (t: TableInfo) => {
        try {
          if (cancelled) return
          const cols: ColumnInfo[] = await api.getColumns(connectionId, database, t.name)
          if (!cancelled) map[t.name] = cols.map(c => c.name)
        } catch (e) { console.warn('Failed to fetch columns for', t.name, e) }
      })
      await Promise.all(batch)
      if (!cancelled) setSchemaMap(map)
    }).catch((e) => console.warn('Failed to fetch schema', e))
    return () => { cancelled = true }
  }, [connectionId, database])

  // CodeMirror extensions
  const extensions = useMemo(() => [
    cmSql({
      dialect: MySQL,
      schema: Object.keys(schemaMap).length > 0
        ? { [database || '']: schemaMap }
        : undefined,
      defaultSchema: database || undefined,
      upperCaseKeywords: true,
    }),
    autocompletion({ defaultKeymap: true, icons: false }),
    oneDark,
    keymap.of([
      { key: 'Mod-Enter', run: () => { runFnRef.current(); return true } },
      { key: 'Mod-Shift-f', run: () => { formatFnRef.current(); return true } },
    ]),
  ], [schemaMap, database])

  const handleFormat = useCallback(() => {
    const formatted = formatSQL(sqlRef.current || '')
    if (formatted !== sqlRef.current) {
      setSql(formatted)
    }
  }, [])

  // Execute SQL directly (used by both Run and pagination)
  const executeSql = useCallback(async (execSql: string) => {
    setRunning(true)
    setError('')
    try {
      const res = await api.executeQuery(connectionId, execSql, database || undefined)
      setResult(res)
      return res
    } catch (err: any) {
      setError(err.message)
      return null
    } finally {
      setRunning(false)
    }
  }, [connectionId, database])

  const handleRun = useCallback(async () => {
    const rawSql = sqlRef.current?.trim() || ''
    if (!rawSql) return

    setResult(null)
    setTotalRows(null)

    if (!hasExplicitLimit(rawSql)) {
      baseSqlRef.current = rawSql
      setCurrentPage(1)

      // Run with LIMIT + OFFSET
      const querySql = `${rawSql} LIMIT ${pageSizeRef.current} OFFSET 0`
      const res = await executeSql(querySql)

      if (res) {
        // Count total in background
        try {
          const countSql = `SELECT COUNT(*) AS _total FROM (${rawSql}) AS _cnt`
          const countRes = await api.executeQuery(connectionId, countSql, database || undefined)
          if (countRes.rows.length > 0) {
            setTotalRows(Number(countRes.rows[0][0]))
          }
        } catch { /* count failed, hide pagination */ }
      }
    } else {
      baseSqlRef.current = ''
      await executeSql(rawSql)
    }
  }, [executeSql])

  // Navigate to a specific page (for pagination)
  const goToPage = useCallback(async (page: number) => {
    if (!baseSqlRef.current) return
    const sql = `${baseSqlRef.current} LIMIT ${pageSizeRef.current} OFFSET ${(page - 1) * pageSizeRef.current}`
    setCurrentPage(page)
    const res = await executeSql(sql)
    if (res && page === 1) {
      // Refresh count when going back to page 1
      try {
        const countSql = `SELECT COUNT(*) AS _total FROM (${baseSqlRef.current}) AS _cnt`
        const countRes = await api.executeQuery(connectionId, countSql, database || undefined)
        if (countRes.rows.length > 0) {
          setTotalRows(Number(countRes.rows[0][0]))
        }
      } catch {}
    }
  }, [executeSql, database, connectionId])

  const changePageSize = useCallback((newSize: number) => {
    setPageSize(newSize)
    baseSqlRef.current = sqlRef.current?.trim() || ''
    if (baseSqlRef.current && !hasExplicitLimit(baseSqlRef.current)) {
      pageSizeRef.current = newSize
      goToPage(1)
    }
  }, [goToPage])

  // Keep refs up to date
  runFnRef.current = handleRun
  formatFnRef.current = handleFormat

  const totalPages = totalRows !== null ? Math.ceil(totalRows / pageSize) : null

  const exportResult = async (format: 'csv' | 'json') => {
    if (!result || !result.columns.length) return
    try {
      const blob = new Blob(
        [format === 'csv'
          ? [result.columns.join(','), ...result.rows.map(r => r.map(c => String(c)).join(','))].join('\n')
          : JSON.stringify(result.rows.map(r => { const o: any = {}; result.columns.forEach((c, i) => { o[c] = r[i] }); return o }), null, 2)],
        { type: format === 'csv' ? 'text/csv' : 'application/json' }
      )
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = `query-result.${format}`; a.click()
      URL.revokeObjectURL(url)
    } catch (e) { console.error(e) }
  }

  const showingPagination = baseSqlRef.current !== '' && totalRows !== null

  return (
    <div className="h-full flex flex-col">
      <div className="border-b border-gray-800">
        <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-900/30 border-b border-gray-800">
          <input
            value={database}
            onChange={e => setDatabase(e.target.value)}
            className="bg-gray-800 border border-gray-700 rounded px-2 py-1 text-xs w-48 focus:outline-none focus:border-blue-500"
            placeholder="数据库 (可选)"
          />
          <div className="flex-1" />
          <button
            onClick={handleFormat}
            className="flex items-center gap-1 px-3 py-1 text-xs bg-gray-700 hover:bg-gray-600 rounded transition-colors"
            title="格式化 SQL (Ctrl+Shift+F)"
          >
            <Wand2 size={12} />
            美化
          </button>
          <button
            onClick={handleRun}
            disabled={running || !sql.trim()}
            className="flex items-center gap-1 px-3 py-1 text-xs bg-green-700 hover:bg-green-600 rounded disabled:opacity-50 transition-colors"
          >
            {running ? <Loader size={12} className="animate-spin" /> : <Play size={12} />}
            运行 (Ctrl+Enter)
          </button>
        </div>

        {/* CodeMirror SQL Editor */}
        <div className="overflow-auto border-b border-gray-800" style={{ maxHeight: '300px' }}>
          <CodeMirror
            value={sql}
            onChange={(value) => setSql(value || '')}
            extensions={extensions}
            theme="dark"
            height="auto"
            minHeight="120px"
            basicSetup={{
              lineNumbers: true,
              foldGutter: false,
              highlightActiveLine: true,
              autocompletion: true,
              bracketMatching: true,
              closeBrackets: true,
              indentOnInput: true,
              tabSize: 2,
            }}
          />
        </div>
      </div>

      {error && (
        <div className="px-4 py-2 text-sm text-red-400 bg-red-900/20 border-b border-red-900/30">{error}</div>
      )}

      <div className="flex-1 overflow-hidden">
        {result ? (
          result.columns.length > 0 ? (
            <div className="h-full overflow-auto">
              {/* Results toolbar */}
              <div className="px-3 py-1 text-xs text-gray-500 border-b border-gray-800 bg-gray-900/30 flex items-center justify-between">
                <span>返回 {result.rowCount} 行 · {result.duration}ms</span>

                {/* Pagination controls */}
                {showingPagination && (
                  <div className="flex items-center gap-3">
                    <select
                      value={pageSize}
                      onChange={e => changePageSize(Number(e.target.value))}
                      className="bg-gray-800 border border-gray-700 rounded px-1.5 py-0.5 text-xs focus:outline-none"
                    >
                      <option value={50}>50 条/页</option>
                      <option value={100}>100 条/页</option>
                      <option value={200}>200 条/页</option>
                      <option value={500}>500 条/页</option>
                      <option value={1000}>1000 条/页</option>
                    </select>
                    <span>
                      第 {currentPage} 页
                      {totalPages !== null ? ` / 共 ${totalPages} 页` : ''}
                      （共 {totalRows} 条）
                    </span>
                    <div className="flex gap-1">
                      <button
                        onClick={() => goToPage(currentPage - 1)}
                        disabled={currentPage <= 1}
                        className="p-0.5 hover:bg-gray-700 rounded disabled:opacity-30"
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <button
                        onClick={() => goToPage(currentPage + 1)}
                        disabled={totalPages !== null && currentPage >= totalPages}
                        className="p-0.5 hover:bg-gray-700 rounded disabled:opacity-30"
                      >
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex gap-1">
                  <button onClick={() => exportResult('csv')} className="px-2 py-0.5 text-xs bg-gray-700 hover:bg-gray-600 rounded">CSV</button>
                  <button onClick={() => exportResult('json')} className="px-2 py-0.5 text-xs bg-gray-700 hover:bg-gray-600 rounded">JSON</button>
                </div>
              </div>

              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-gray-800 sticky top-0">
                    {result.columns.map(col => (
                      <th key={col} className="px-3 py-2 text-left text-gray-400 font-medium border-b border-gray-700 whitespace-nowrap">{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((row, ri) => (
                    <tr key={ri} className="hover:bg-gray-800/30 transition-colors">
                      {row.map((cell: any, ci: number) => (
                        <td key={ci} className="px-3 py-1.5 text-gray-300 border-b border-gray-800 whitespace-nowrap max-w-xs truncate">
                          {cell === null ? <span className="text-gray-600 italic">NULL</span> : String(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex items-center justify-center h-full text-gray-500 text-sm">
              查询已执行，影响 {result.affectedRows || 0} 行 · {result.duration}ms
            </div>
          )
        ) : (
          <div className="flex items-center justify-center h-full text-gray-500 text-sm">编写 SQL 并点击运行</div>
        )}
      </div>
    </div>
  )
}
