import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { useEffect } from 'react'
import { Layout } from './components/Layout'
import { SettingsPage } from './components/SettingsPage'
import { ConnectionList } from './components/ConnectionList'
import { TerminalView } from './components/TerminalView'
import { useConnectionStore } from './stores/connectionStore'
import { useSettingsStore } from './stores/settingsStore'

export default function App() {
  const fetchConnections = useConnectionStore(s => s.fetchConnections)
  const fetchSettings = useSettingsStore(s => s.fetch)

  useEffect(() => {
    fetchConnections()
    fetchSettings()
  }, [])

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<ConnectionList />} />
          <Route path="/terminal/:id" element={<TerminalView />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
