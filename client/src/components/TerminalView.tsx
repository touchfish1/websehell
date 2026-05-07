import { useEffect, useRef, useCallback } from 'react'
import { useParams } from 'react-router-dom'
import { Terminal } from 'xterm'
import { FitAddon } from 'xterm-addon-fit'
import 'xterm/css/xterm.css'
import { useWebSocket } from '../hooks/useWebSocket'
import { useTerminalStore } from '../stores/terminalStore'
import { useConnectionStore } from '../stores/connectionStore'
import { TabBar } from './TabBar'
import { StatusBar } from './StatusBar'

export function TerminalView() {
  const { id } = useParams()
  const terminalRef = useRef<HTMLDivElement>(null)
  const xtermRef = useRef<{ term: Terminal; fit: FitAddon } | null>(null)
  const openTab = useTerminalStore(s => s.openTab)
  const connections = useConnectionStore(s => s.connections)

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

  // Initialize xterm.js
  useEffect(() => {
    if (!terminalRef.current || !id) return

    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: 'block',
      fontSize: 14,
      fontFamily: 'Menlo, Monaco, "Courier New", monospace',
      theme: {
        background: '#0d1117',
        foreground: '#c9d1d9',
        cursor: '#c9d1d9',
        selectionBackground: '#3b4252',
        black: '#484f58',
        red: '#ff7b72',
        green: '#3fb950',
        yellow: '#d29922',
        blue: '#58a6ff',
        magenta: '#bc8cff',
        cyan: '#39c5cf',
        white: '#b1bac4',
        brightBlack: '#6e7681',
        brightRed: '#ffa198',
        brightGreen: '#56d364',
        brightYellow: '#e3b341',
        brightBlue: '#79c0ff',
        brightMagenta: '#d2a8ff',
        brightCyan: '#56d4dd',
        brightWhite: '#f0f6fc',
      },
    })

    const fit = new FitAddon()
    term.loadAddon(fit)

    term.open(terminalRef.current)
    // Small delay to ensure the terminal is mounted before fitting
    setTimeout(() => fit.fit(), 50)

    // Send user input to WebSocket
    term.onData((data) => {
      send(data)
    })

    // Send resize events
    const onResize = () => {
      try { fit.fit() } catch {}
      sendJson({ type: 'resize', cols: term.cols, rows: term.rows })
    }
    window.addEventListener('resize', onResize)

    // Periodic resize check (for when container changes size)
    const resizeInterval = setInterval(() => {
      try { fit.fit() } catch {}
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
      <div className="flex-1 relative">
        <div ref={terminalRef} className="absolute inset-0" />
      </div>
      <StatusBar />
    </div>
  )
}
