import { useState } from 'react'
import { useDBExplorerStore } from '../stores/databaseStore'
import { api } from '../lib/api'
import { ChevronRight, ChevronDown, Database, Table, Columns, Loader } from 'lucide-react'

interface Props {
  connectionId: string
}

export function DBTree({ connectionId }: Props) {
  const {
    databases, loadingDatabases, expandedDatabases,
    tables, loadingTables,
    selectedDatabase, selectedTable,
    fetchDatabases, fetchTables, fetchColumns,
    toggleDatabase, setSelectedDatabase, setSelectedTable,
  } = useDBExplorerStore()

  const [expandedTables, setExpandedTables] = useState<Record<string, boolean>>({})

  const handleDatabaseClick = async (db: string) => {
    toggleDatabase(db)
    if (!expandedDatabases[db]) {
      setSelectedDatabase(db)
      await fetchTables(connectionId, db)
    }
  }

  const handleTableClick = async (db: string, table: string) => {
    setSelectedTable(table)
    const key = `${db}.${table}`
    setExpandedTables(prev => ({ ...prev, [key]: !prev[key] }))
    await fetchColumns(connectionId, db, table)
  }

  return (
    <div className="text-sm">
      {loadingDatabases && (
        <div className="flex items-center gap-2 px-3 py-2 text-xs text-gray-500">
          <Loader size={12} className="animate-spin" /> 加载中...
        </div>
      )}

      {!loadingDatabases && databases.length === 0 && (
        <p className="text-xs text-gray-500 px-3 py-2">暂无数据库</p>
      )}

      {databases.map(db => (
        <div key={db.name}>
          <button
            onClick={() => handleDatabaseClick(db.name)}
            className={`flex items-center gap-1 w-full px-3 py-1.5 text-left hover:bg-gray-800 transition-colors ${
              selectedDatabase === db.name ? 'bg-gray-800 text-blue-400' : 'text-gray-300'
            }`}
          >
            {expandedDatabases[db.name] ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            <Database size={14} className="text-yellow-500" />
            <span className="truncate">{db.name}</span>
          </button>

          {expandedDatabases[db.name] && (
            <div className="ml-4">
              {loadingTables && selectedDatabase === db.name && (
                <div className="flex items-center gap-2 px-3 py-1 text-xs text-gray-500">
                  <Loader size={10} className="animate-spin" /> 加载中...
                </div>
              )}

              {!loadingTables && selectedDatabase === db.name && tables.length === 0 && (
                <p className="text-xs text-gray-600 px-3 py-1">暂无表</p>
              )}

              {!loadingTables && tables.map(table => {
                const tableKey = `${db.name}.${table.name}`
                const isExpanded = expandedTables[tableKey]
                return (
                  <div key={table.name}>
                    <button
                      onClick={() => handleTableClick(db.name, table.name)}
                      className={`flex items-center gap-1 w-full px-3 py-1 text-left hover:bg-gray-800 transition-colors ${
                        selectedTable === table.name ? 'bg-gray-800 text-blue-400' : 'text-gray-400'
                      }`}
                    >
                      {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                      <Table size={12} className={table.type === 'VIEW' ? 'text-cyan-400' : 'text-blue-400'} />
                      <span className="truncate text-xs">{table.name}</span>
                    </button>

                    {isExpanded && (
                      <div className="ml-4 border-l border-gray-700 pl-2">
                        <ColumnsInfo connectionId={connectionId} db={db.name} table={table.name} />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

function ColumnsInfo({ connectionId, db, table }: { connectionId: string; db: string; table: string }) {
  const { columns, loadingColumns, fetchColumns } = useDBExplorerStore()
  const [fetched, setFetched] = useState(false)
  if (!fetched) {
    setFetched(true)
    fetchColumns(connectionId, db, table)
  }

  if (loadingColumns) {
    return <div className="text-xs text-gray-600 px-2 py-1">加载列信息...</div>
  }

  return (
    <div>
      {columns.map(col => (
        <div key={col.name} className="flex items-center gap-1 px-2 py-0.5 text-xs text-gray-500 hover:text-gray-300">
          <Columns size={10} />
          <span>{col.name}</span>
          <span className="text-gray-600 ml-1">{col.type}</span>
          {col.key === 'PRI' && <span className="text-yellow-500 ml-1" title="主键">PK</span>}
        </div>
      ))}
    </div>
  )
}
