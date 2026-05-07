import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { useEffect } from 'react'
import { Toaster } from 'sonner'
import { Layout } from './components/Layout'
import { SettingsPage } from './components/SettingsPage'
import { ConnectionList } from './components/ConnectionList'
import { TerminalView } from './components/TerminalView'
import { DBConnectionList } from './components/DBConnectionList'
import { DBExplorer } from './components/DBExplorer'
import { SFTPBrowser } from './components/SFTPBrowser'
import { useConnectionStore } from './stores/connectionStore'
import { useSettingsStore } from './stores/settingsStore'

export default function App() {
  const fetchConnections = useConnectionStore(s => s.fetchConnections)
  const fetchSettings = useSettingsStore(s => s.fetch)

  useEffect(() => {
    fetchConnections()
    fetchSettings()
    useConnectionStore.getState().fetchDBConnections()
  }, [])

  return (
    <BrowserRouter>
      <Toaster richColors position="top-right" />
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<ConnectionList />} />
          <Route path="/terminal/:id" element={<TerminalView />} />
          <Route path="/databases" element={<DBConnectionList />} />
          <Route path="/databases/:id" element={<DBExplorer />} />
          <Route path="/sftp/:id" element={<SFTPBrowser />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
