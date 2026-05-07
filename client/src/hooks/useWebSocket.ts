import { useRef, useCallback, useEffect } from 'react'
import { useTerminalStore } from '../stores/terminalStore'

interface UseWebSocketOptions {
  connectionId: string
  onData: (data: string) => void
}

export function useWebSocket({ connectionId, onData }: UseWebSocketOptions) {
  const wsRef = useRef<WebSocket | null>(null)
  const reconnectAttempt = useRef(0)
  const shouldReconnect = useRef(true)
  const keepaliveRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const setTabStatus = useTerminalStore(s => s.setTabStatus)
  const sendBufferRef = useRef<string[]>([])

  const flushBuffer = useCallback(() => {
    const ws = wsRef.current
    if (!ws || ws.readyState !== WebSocket.OPEN) return
    const buffer = sendBufferRef.current
    sendBufferRef.current = []
    for (const data of buffer) {
      ws.send(data)
    }
  }, [])

  const connect = useCallback(() => {
    shouldReconnect.current = true
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const host = window.location.host
    const url = `${protocol}//${host}/ws?connectionId=${connectionId}`

    const ws = new WebSocket(url)
    ws.binaryType = 'arraybuffer'

    ws.onopen = () => {
      reconnectAttempt.current = 0
      setTabStatus(connectionId, 'connected')
      flushBuffer()
    }

    ws.onmessage = (event) => {
      if (typeof event.data === 'string') {
        // JSON control message
        try {
          const msg = JSON.parse(event.data)
          if (msg.type === 'error') {
            setTabStatus(connectionId, 'disconnected')
          }
        } catch {
          // Plain text = terminal output
          onData(event.data)
        }
      } else {
        // Binary data = terminal output
        const decoder = new TextDecoder()
        onData(decoder.decode(event.data))
      }
    }

    ws.onclose = () => {
      setTabStatus(connectionId, 'disconnected')
      if (!shouldReconnect.current) return
      // Reconnect with exponential backoff
      const delay = Math.min(1000 * Math.pow(2, reconnectAttempt.current), 30000)
      reconnectAttempt.current++
      setTimeout(connect, delay)
    }

    ws.onerror = () => {
      ws.close()
    }

    // Send keepalive pings every 30 seconds
    const keepaliveInterval = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'keepalive' }))
      }
    }, 30000)
    keepaliveRef.current = keepaliveInterval

    wsRef.current = ws
  }, [connectionId, onData, setTabStatus, flushBuffer])

  const send = useCallback((data: string | ArrayBuffer) => {
    const text = typeof data === 'string' ? data : new TextDecoder().decode(data)
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(text)
    } else {
      // Buffer data for when connection re-establishes
      sendBufferRef.current.push(text)
    }
  }, [])

  const sendJson = useCallback((obj: object) => {
    send(JSON.stringify(obj))
  }, [send])

  const disconnect = useCallback(() => {
    shouldReconnect.current = false
    if (keepaliveRef.current) clearInterval(keepaliveRef.current)
    wsRef.current?.close()
    wsRef.current = null
    sendBufferRef.current = []
  }, [])

  useEffect(() => {
    connect()
    return () => {
      if (keepaliveRef.current) clearInterval(keepaliveRef.current)
      disconnect()
    }
  }, [connectionId])

  return { send, sendJson }
}
