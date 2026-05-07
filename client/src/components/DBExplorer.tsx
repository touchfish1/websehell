import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { useDBExplorerStore } from '../stores/databaseStore'
import { DBTree } from './DBTree'
import { DataGrid } from './DataGrid'
import { SQLEditor } from './SQLEditor'
import { RedisExplorer } from './RedisExplorer'
import { TableDesigner } from './TableDesigner'
import { ArrowLeft, Plug, PlugZap, Loader, Database } from 'lucide-react'
import type { DatabaseConnection } from 'shared/types'

export function DBExplorer() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [connection, setConnection] = useState<DatabaseConnection | null>(null)
  const [connecting, setConnecting] = useState(false)
  const [error, setError] = useState('')
  const store = useDBExplorerStore()
  const connected = id ? !!store.connectedIds[id] : false

  useEffect(() => {
    if (!id) return
    api.getDBConnection(id).then(conn => {
      setConnection(conn)
      // Auto-connect when entering the page
      if (!store.connectedIds[id]) {
        api.connectDB(id).then(res => {
          if (res.success) {
            store.reset()
            store.setConnected(id, true)
          }
        }).catch(() => {})
      }
    }).catch(() => navigate('/databases'))
  }, [id])

  useEffect(() => {
    if (id && connected && store.databases.length === 0 && !store.loadingDatabases) {
      store.fetchDatabases(id)
    }
  }, [id, connected])

  const handleConnect = async () => {
    if (!id) return
    setConnecting(true)
    setError('')
    try {
      const res = await api.connectDB(id)
      if (res.success) {
        store.reset()
        store.setConnected(id, true)
      } else {
        setError('连接失败')
      }
    } catch (err: any) {
      setError(err.message)
    }
    setConnecting(false)
  }

  const handleDisconnect = () => {
    if (!id) return
    api.disconnectDB(id).then(() => {
      store.setConnected(id, false)
      store.reset()
    })
  }

  if (!connection) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loader size={24} className="animate-spin text-gray-500" />
      </div>
    )
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-2 bg-gray-900 border-b border-gray-800">
        <button onClick={() => navigate('/databases')} className="p-1 hover:bg-gray-700 rounded">
          <ArrowLeft size={16} />
        </button>
        <Database size={16} className="text-emerald-400" />
        <span className="text-sm font-medium">{connection.name}</span>
        <span className="text-xs text-gray-500">{connection.host}:{connection.port}</span>
        <div className="flex-1" />
        {error && <span className="text-xs text-red-400">{error}</span>}
        {connected ? (
          <button onClick={handleDisconnect}
            className="flex items-center gap-1 px-3 py-1 text-xs bg-gray-800 hover:bg-gray-700 rounded transition-colors">
            <PlugZap size={12} /> 断开
          </button>
        ) : (
          <button onClick={handleConnect} disabled={connecting}
            className="flex items-center gap-1 px-3 py-1 text-xs bg-blue-600 hover:bg-blue-500 rounded transition-colors disabled:opacity-50">
            {connecting ? <Loader size={12} className="animate-spin" /> : <Plug size={12} />}
            连接
          </button>
        )}
      </div>

      {/* Body: Tree + Content */}
      {connected && id && connection?.type === 'redis' ? (
        <RedisExplorer connectionId={id} />
      ) : (
        <div className="flex flex-1 overflow-hidden">
          <div className="w-64 bg-gray-900/50 border-r border-gray-800 overflow-y-auto">
            {id && <DBTree connectionId={id} />}
          </div>

          <div className="flex-1 flex flex-col overflow-hidden">
            {id ? <DBContent connectionId={id} dbType={connection.type} /> : (
              <div className="flex-1 flex items-center justify-center text-gray-500 text-sm">
                在左侧树中选择一个表浏览数据或执行 SQL 查询
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function DBContent({ connectionId, dbType }: { connectionId: string; dbType: string }) {
  const { selectedTable, selectedDatabase } = useDBExplorerStore()
  const [view, setView] = useState<'browse' | 'query' | 'structure'>('browse')

  return (
    <>
      <div className="flex items-center gap-1 px-3 py-1 border-b border-gray-800 bg-gray-900/30">
        <button
          onClick={() => setView('browse')}
          className={`px-3 py-1 text-xs rounded ${view === 'browse' ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-gray-200'}`}
        >
          数据浏览
        </button>
        <button
          onClick={() => setView('query')}
          className={`px-3 py-1 text-xs rounded ${view === 'query' ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-gray-200'}`}
        >
          SQL 查询
        </button>
        <button
          onClick={() => setView('structure')}
          className={`px-3 py-1 text-xs rounded ${view === 'structure' ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-gray-200'}`}
        >
          表结构
        </button>
      </div>

      <div className="flex-1 overflow-hidden">
        {view === 'browse' ? (
          selectedTable && selectedDatabase ? (
            <DataGrid connectionId={connectionId} database={selectedDatabase} table={selectedTable} />
          ) : (
            <div className="flex items-center justify-center h-full text-gray-500 text-sm">
              在左侧树中选择一个表
            </div>
          )
        ) : view === 'query' ? (
          <SQLEditor connectionId={connectionId} database={selectedDatabase} table={selectedTable} />
        ) : view === 'structure' && selectedTable && selectedDatabase ? (
          <TableDesigner connectionId={connectionId} database={selectedDatabase} table={selectedTable} dbType={dbType} />
        ) : (
          <div className="flex items-center justify-center h-full text-gray-500 text-sm">
            在左侧树中选择一个表
          </div>
        )}
      </div>
    </>
  )
}
