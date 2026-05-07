import { useEffect, useRef, useCallback } from 'react'
import { useParams } from 'react-router-dom'
import { Terminal } from 'xterm'
import { FitAddon } from 'xterm-addon-fit'
import 'xterm/css/xterm.css'
import { useWebSocket } from '../hooks/useWebSocket'
import { useTerminalStore } from '../stores/terminalStore'
import { useConnectionStore } from '../stores/connectionStore'
import { useSettingsStore } from '../stores/settingsStore'
import { getTerminalTheme } from '../lib/themes'
import { TabBar } from './TabBar'
import { StatusBar } from './StatusBar'
import { CommandSnippets } from './CommandSnippets'

export function TerminalView() {
  const { id } = useParams()
  const terminalRef = useRef<HTMLDivElement>(null)
  const xtermRef = useRef<{ term: Terminal; fit: FitAddon } | null>(null)
  const openTab = useTerminalStore(s => s.openTab)
  const connections = useConnectionStore(s => s.connections)
  const settings = useSettingsStore()

  const conn = connections.find(c => c.id === id)
  const title = conn?.name || 'Terminal'

  // Open tab when component mounts
  useEffect(() => {
    if (id) openTab(id, title)
  }, [id])

  const onTerminalData = useCallback((data: string) => {
    xtermRef.current?.term.write(data)
  }, [])

  const { send, sendJson } = useWebSocket({
    connectionId: id || '',
    onData: onTerminalData,
  })

  // Keep a ref to sendJson so the terminal effect can use it without re-running
  const sendJsonRef = useRef(sendJson)
  sendJsonRef.current = sendJson

  // Initialize xterm.js
  useEffect(() => {
    if (!terminalRef.current || !id) return

    const theme = getTerminalTheme(settings.terminalTheme || 'github-dark')

    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: 'block',
      fontSize: settings.fontSize,
      fontFamily: settings.fontFamily || 'Menlo, Monaco, "Courier New", monospace',
      theme: theme.colors,
    })

    const fit = new FitAddon()
    term.loadAddon(fit)

    // Open terminal with retry if container has zero size
    const openTerminal = () => {
      if (!terminalRef.current) return
      try {
        term.open(terminalRef.current)
        try {
          fit.fit()
          sendJsonRef.current({ type: 'resize', cols: term.cols, rows: term.rows })
        } catch {
          // Retry fit after a frame if initial dimensions are zero
          requestAnimationFrame(() => {
            try {
              fit.fit()
              sendJsonRef.current({ type: 'resize', cols: term.cols, rows: term.rows })
            } catch {}
          })
        }
      } catch (err) {
        // Retry once if open failed (container not ready)
        setTimeout(() => {
          if (!terminalRef.current) return
          try {
            term.open(terminalRef.current)
            fit.fit()
            sendJsonRef.current({ type: 'resize', cols: term.cols, rows: term.rows })
          } catch {}
        }, 100)
      }
    }

    openTerminal()

    // Send user input to WebSocket
    term.onData((data) => {
      send(data)
    })

    // Send resize events on window resize
    const onResize = () => {
      try {
        fit.fit()
        sendJsonRef.current({ type: 'resize', cols: term.cols, rows: term.rows })
      } catch {}
    }
    window.addEventListener('resize', onResize)

    // Periodic resize check (keeps terminal size in sync with container)
    const resizeInterval = setInterval(() => {
      try {
        const prev = { cols: term.cols, rows: term.rows }
        fit.fit()
        if (term.cols !== prev.cols || term.rows !== prev.rows) {
          sendJsonRef.current({ type: 'resize', cols: term.cols, rows: term.rows })
        }
      } catch {}
    }, 2000)

    xtermRef.current = { term, fit }

    return () => {
      window.removeEventListener('resize', onResize)
      clearInterval(resizeInterval)
      term.dispose()
      xtermRef.current = null
    }
  }, [id])

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <TabBar />
      <div className="flex-1 relative min-h-[100px]">
        <div ref={terminalRef} className="absolute inset-0" />
      </div>
      <CommandSnippets onSendCommand={(cmd) => send(cmd + '\n')} />
      <StatusBar />
    </div>
  )
}
