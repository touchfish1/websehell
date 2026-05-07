# WebShell UX & Feature Enhancement Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform the basic SSH terminal into a polished web-based Xshell alternative with connection management, terminal enhancements, and productivity features.

**Architecture:** Each feature is self-contained with frontend components, Zustand store updates, and backend API changes. The shared types are updated first to support new fields. All features use the existing xterm.js + WebSocket + ssh2 pipeline.

**Tech Stack:** React 19 + TypeScript + Zustand + Tailwind CSS + xterm.js (frontend), Express + sql.js + Drizzle ORM + ssh2 (backend)

---

### Task 1: Connection Groups & Collapsible Sidebar Tree

**Files:**
- Modify: `shared/types.ts` - add group color/icon fields to Connection interface
- Modify: `server/src/db/schema.ts` - add group_color, group_icon, is_pinned, sort_order columns
- Modify: `server/src/routes/connections.ts` - include new fields in CREATE/UPDATE/mapConnection
- Create: `client/src/stores/uiStore.ts` - sidebar collapsed state, group expansion state
- Rewrite: `client/src/components/Sidebar.tsx` - collapsible groups with tree view
- Modify: `client/src/components/SSHConnectionForm.tsx` - add group color picker
- Modify: `client/src/lib/api.ts` - no changes needed (API already passes all body fields)

**Details:**

- [ ] **Step 1: Update shared types**

In `shared/types.ts`, add to `Connection`:
```ts
export interface Connection {
  // ... existing fields
  groupColor?: string
  groupIcon?: string
  isPinned: boolean
  sortOrder: number
}
```

To `CreateConnectionBody`:
```ts
export interface CreateConnectionBody {
  // ... existing fields
  groupColor?: string
  isPinned?: boolean
  sortOrder?: number
}
```

- [ ] **Step 2: Update DB schema**

In `server/src/db/schema.ts`, add to connections table:
```ts
export const connections = sqliteTable('connections', {
  // ... existing fields
  isPinned: integer('is_pinned').default(0),
  sortOrder: integer('sort_order').default(0),
  groupColor: text('group_color'),
  groupIcon: text('group_icon'),
})
```

- [ ] **Step 3: Update server routes**

In `server/src/routes/connections.ts`, update `mapConnection`:
```ts
function mapConnection(row: any) {
  return {
    // ... existing fields
    isPinned: !!row.isPinned,
    sortOrder: row.sortOrder || 0,
    groupColor: row.groupColor || null,
    groupIcon: row.groupIcon || null,
  }
}
```

In CREATE handler, add defaults:
```ts
const data: any = {
  // ... existing
  isPinned: body.isPinned ? 1 : 0,
  sortOrder: body.sortOrder || 0,
  groupColor: body.groupColor || null,
  groupIcon: body.groupIcon || null,
}
```

In UPDATE handler, add to updates:
```ts
const updates: any = {
  // ... existing
  isPinned: body.isPinned !== undefined ? (body.isPinned ? 1 : 0) : existing.isPinned,
  sortOrder: body.sortOrder !== undefined ? body.sortOrder : existing.sortOrder,
  groupColor: body.groupColor !== undefined ? body.groupColor : existing.groupColor,
  groupIcon: body.groupIcon !== undefined ? body.groupIcon : existing.groupIcon,
}
```

- [ ] **Step 4: Create UI store**

Create `client/src/stores/uiStore.ts`:
```ts
import { create } from 'zustand'

interface UIState {
  sidebarCollapsed: boolean
  collapsedGroups: Record<string, boolean>
  searchQuery: string
  toggleSidebar: () => void
  toggleGroup: (groupName: string) => void
  setSearchQuery: (query: string) => void
}

export const useUIStore = create<UIState>((set, get) => ({
  sidebarCollapsed: false,
  collapsedGroups: {},
  searchQuery: '',
  toggleSidebar: () => set({ sidebarCollapsed: !get().sidebarCollapsed }),
  toggleGroup: (groupName) => set({
    collapsedGroups: {
      ...get().collapsedGroups,
      [groupName]: !get().collapsedGroups[groupName],
    }
  }),
  setSearchQuery: (query) => set({ searchQuery: query }),
}))
```

- [ ] **Step 5: Rewrite Sidebar with groups tree**

Replace `client/src/components/Sidebar.tsx`:
```tsx
import { NavLink, useNavigate } from 'react-router-dom'
import { Terminal, Settings, Plus, Search, ChevronDown, ChevronRight, Pin } from 'lucide-react'
import { useConnectionStore } from '../stores/connectionStore'
import { useUIStore } from '../stores/uiStore'
import { useState, useMemo } from 'react'
import { ConnectionDialog } from './ConnectionDialog'

export function Sidebar() {
  const connections = useConnectionStore(s => s.connections)
  const { searchQuery, setSearchQuery, collapsedGroups, toggleGroup } = useUIStore()
  const [dialogOpen, setDialogOpen] = useState(false)

  const grouped = useMemo(() => {
    const filtered = connections.filter(c =>
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.host.toLowerCase().includes(searchQuery.toLowerCase())
    )
    const groups: Record<string, typeof filtered> = {}
    for (const conn of filtered) {
      const g = conn.groupName || 'Default'
      if (!groups[g]) groups[g] = []
      groups[g].push(conn)
    }
    // Sort groups, sort connections within groups by sortOrder then name
    for (const g of Object.keys(groups)) {
      groups[g].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0) || a.name.localeCompare(b.name))
    }
    const sorted = Object.entries(groups).sort(([a], [b]) => a.localeCompare(b))
    return Object.fromEntries(sorted)
  }, [connections, searchQuery])

  return (
    <>
      <aside className="w-60 bg-gray-900 border-r border-gray-800 flex flex-col">
        <div className="p-3 border-b border-gray-800 flex items-center justify-between">
          <h1 className="text-sm font-semibold text-gray-100 flex items-center gap-2">
            <Terminal size={16} /> WebShell
          </h1>
          <button onClick={() => setDialogOpen(true)} className="p-1 hover:bg-gray-700 rounded transition-colors" title="新建连接">
            <Plus size={16} />
          </button>
        </div>

        {/* Search */}
        <div className="p-2 border-b border-gray-800">
          <div className="flex items-center gap-1 bg-gray-800 rounded px-2 py-1">
            <Search size={12} className="text-gray-500" />
            <input
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="bg-transparent text-xs w-full outline-none placeholder-gray-500"
              placeholder="搜索连接..."
            />
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-2 space-y-1">
          {Object.keys(grouped).length === 0 && (
            <p className="text-xs text-gray-500 text-center py-4">暂无连接</p>
          )}
          {Object.entries(grouped).map(([groupName, conns]) => (
            <div key={groupName}>
              <button
                onClick={() => toggleGroup(groupName)}
                className="flex items-center gap-1 w-full px-1 py-1 text-xs text-gray-400 hover:text-gray-200"
              >
                {collapsedGroups[groupName] ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                <span>{groupName}</span>
                <span className="text-gray-600">({conns.length})</span>
              </button>
              {!collapsedGroups[groupName] && conns.map(conn => (
                <NavLink
                  key={conn.id}
                  to={`/terminal/${conn.id}`}
                  className={({ isActive }) =>
                    `flex items-center gap-2 px-3 py-1.5 rounded text-sm transition-colors ${
                      isActive ? 'bg-gray-700 text-white' : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'
                    }`
                  }
                >
                  {conn.isPinned && <Pin size={10} className="text-blue-400 shrink-0" />}
                  <span className="truncate">{conn.name}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="p-2 border-t border-gray-800">
          <NavLink to="/settings" className={({ isActive }) =>
            `flex items-center gap-2 px-3 py-2 rounded text-sm transition-colors ${
              isActive ? 'bg-gray-700 text-white' : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'
            }`
          }>
            <Settings size={14} /> 设置
          </NavLink>
        </div>
      </aside>
      <ConnectionDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />
    </>
  )
}
```

- [ ] **Step 6: Add pin/favorite to ConnectionList items**

In `client/src/components/ConnectionList.tsx`, add pin toggle button alongside edit/delete:
```tsx
// After the edit button, before delete button, add:
<button
  onClick={async (e) => {
    e.stopPropagation()
    await api.updateConnection(conn.id, { ...conn, isPinned: !conn.isPinned })
    useConnectionStore.getState().fetchConnections()
  }}
  className={`p-1.5 opacity-0 group-hover:opacity-100 transition-all ${
    conn.isPinned ? 'text-blue-400' : 'text-gray-500 hover:text-blue-400'
  }`}
  title={conn.isPinned ? '取消固定' : '置顶'}
>
  <Pin size={14} />
</button>
```

Add import: `import { api } from '../lib/api'` (if not already imported).


### Task 2: Terminal Themes

**Files:**
- Modify: `client/src/components/TerminalView.tsx` - theme selection UI
- Create: `client/src/lib/themes.ts` - terminal color theme definitions
- Modify: `client/src/stores/settingsStore.ts` - add terminalTheme field
- Modify: `shared/types.ts` - add terminalTheme to AppSettings

- [ ] **Step 1: Add terminalTheme to shared types**

In `shared/types.ts`, add to `AppSettings`:
```ts
export interface AppSettings {
  // ... existing
  terminalTheme: string
}
```

Default value: `'github-dark'`

- [ ] **Step 2: Create theme definitions**

Create `client/src/lib/themes.ts`:
```ts
export interface TerminalTheme {
  name: string
  label: string
  colors: {
    background: string
    foreground: string
    cursor: string
    selectionBackground: string
    black: string
    red: string
    green: string
    yellow: string
    blue: string
    magenta: string
    cyan: string
    white: string
    brightBlack: string
    brightRed: string
    brightGreen: string
    brightYellow: string
    brightBlue: string
    brightMagenta: string
    brightCyan: string
    brightWhite: string
  }
}

export const TERMINAL_THEMES: TerminalTheme[] = [
  {
    name: 'github-dark',
    label: 'GitHub Dark',
    colors: {
      background: '#0d1117', foreground: '#c9d1d9', cursor: '#c9d1d9', selectionBackground: '#3b4252',
      black: '#484f58', red: '#ff7b72', green: '#3fb950', yellow: '#d29922',
      blue: '#58a6ff', magenta: '#bc8cff', cyan: '#39c5cf', white: '#b1bac4',
      brightBlack: '#6e7681', brightRed: '#ffa198', brightGreen: '#56d364',
      brightYellow: '#e3b341', brightBlue: '#79c0ff', brightMagenta: '#d2a8ff',
      brightCyan: '#56d4dd', brightWhite: '#f0f6fc',
    },
  },
  {
    name: 'dracula',
    label: 'Dracula',
    colors: {
      background: '#282a36', foreground: '#f8f8f2', cursor: '#f8f8f2', selectionBackground: '#44475a',
      black: '#21222c', red: '#ff5555', green: '#50fa7b', yellow: '#f1fa8c',
      blue: '#bd93f9', magenta: '#ff79c6', cyan: '#8be9fd', white: '#f8f8f2',
      brightBlack: '#6272a4', brightRed: '#ff6e6e', brightGreen: '#69ff94',
      brightYellow: '#ffffa5', brightBlue: '#d6acff', brightMagenta: '#ff92df',
      brightCyan: '#a4ffff', brightWhite: '#ffffff',
    },
  },
  {
    name: 'nord',
    label: 'Nord',
    colors: {
      background: '#2e3440', foreground: '#d8dee9', cursor: '#d8dee9', selectionBackground: '#434c5e',
      black: '#3b4252', red: '#bf616a', green: '#a3be8c', yellow: '#ebcb8b',
      blue: '#81a1c1', magenta: '#b48ead', cyan: '#88c0d0', white: '#e5e9f0',
      brightBlack: '#4c566a', brightRed: '#bf616a', brightGreen: '#a3be8c',
      brightYellow: '#ebcb8b', brightBlue: '#81a1c1', brightMagenta: '#b48ead',
      brightCyan: '#8fbcbb', brightWhite: '#eceff4',
    },
  },
  {
    name: 'one-dark',
    label: 'One Dark',
    colors: {
      background: '#1e2127', foreground: '#abb2bf', cursor: '#abb2bf', selectionBackground: '#3e4452',
      black: '#1e2127', red: '#e06c75', green: '#98c379', yellow: '#d19a66',
      blue: '#61afef', magenta: '#c678dd', cyan: '#56b6c2', white: '#abb2bf',
      brightBlack: '#5c6370', brightRed: '#e06c75', brightGreen: '#98c379',
      brightYellow: '#d19a66', brightBlue: '#61afef', brightMagenta: '#c678dd',
      brightCyan: '#56b6c2', brightWhite: '#ffffff',
    },
  },
  {
    name: 'solarized-dark',
    label: 'Solarized Dark',
    colors: {
      background: '#002b36', foreground: '#839496', cursor: '#839496', selectionBackground: '#073642',
      black: '#073642', red: '#dc322f', green: '#859900', yellow: '#b58900',
      blue: '#268bd2', magenta: '#d33682', cyan: '#2aa198', white: '#eee8d5',
      brightBlack: '#002b36', brightRed: '#cb4b16', brightGreen: '#586e75',
      brightYellow: '#657b83', brightBlue: '#839496', brightMagenta: '#6c71c4',
      brightCyan: '#93a1a1', brightWhite: '#fdf6e3',
    },
  },
  {
    name: 'material',
    label: 'Material',
    colors: {
      background: '#263238', foreground: '#eeffff', cursor: '#eeffff', selectionBackground: '#37474f',
      black: '#000000', red: '#ff5370', green: '#c3e88d', yellow: '#ffcb6b',
      blue: '#82aaff', magenta: '#c792ea', cyan: '#89ddff', white: '#eeffff',
      brightBlack: '#546e7a', brightRed: '#ff5370', brightGreen: '#c3e88d',
      brightYellow: '#ffcb6b', brightBlue: '#82aaff', brightMagenta: '#c792ea',
      brightCyan: '#89ddff', brightWhite: '#ffffff',
    },
  },
]

export function getTerminalTheme(name: string): TerminalTheme['colors'] {
  return TERMINAL_THEMES.find(t => t.name === name)?.colors ?? TERMINAL_THEMES[0].colors
}
```

- [ ] **Step 3: Update settings store**

In `client/src/stores/settingsStore.ts`, add `terminalTheme`:
```ts
interface SettingsState extends AppSettings {
  // ... existing
}

// Default in create:
// terminalTheme: 'github-dark',
```

And in fetch/update, `terminalTheme` is already included since it spreads `AppSettings`.

- [ ] **Step 4: Update SettingsPage with theme selector**

In `client/src/components/SettingsPage.tsx`, add after the font size section:
```tsx
<section className="bg-gray-900 rounded-lg border border-gray-800 p-4">
  <h3 className="text-sm font-medium mb-3">终端主题</h3>
  <select
    value={settings.terminalTheme || 'github-dark'}
    onChange={e => settings.update({ terminalTheme: e.target.value })}
    className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
  >
    {TERMINAL_THEMES.map(t => (
      <option key={t.name} value={t.name}>{t.label}</option>
    ))}
  </select>
</section>
```

Add import: `import { TERMINAL_THEMES } from '../lib/themes'`

- [ ] **Step 5: Apply selected theme in TerminalView**

In `client/src/components/TerminalView.tsx`, replace hardcoded theme with:
```tsx
import { useSettingsStore } from '../stores/settingsStore'
import { getTerminalTheme } from '../lib/themes'

// Inside component:
const terminalTheme = useSettingsStore(s => s.terminalTheme)

// In Terminal constructor:
const term = new Terminal({
  cursorBlink: true,
  cursorStyle: 'block',
  fontSize: settings.fontSize, // from useSettingsStore
  fontFamily: settings.fontFamily,
  theme: getTerminalTheme(terminalTheme || 'github-dark'),
})
```


### Task 3: Quick Connect

**Files:**
- Create: `client/src/components/QuickConnect.tsx` - quick connect dialog
- Modify: `client/src/components/Sidebar.tsx` - add quick connect button
- Modify: `client/src/lib/api.ts` - no changes needed

- [ ] **Step 1: Create QuickConnect component**

Create `client/src/components/QuickConnect.tsx`:
```tsx
import { useState } from 'react'
import { X, Terminal } from 'lucide-react'
import { api } from '../lib/api'
import { useConnectionStore } from '../stores/connectionStore'
import { useTerminalStore } from '../stores/terminalStore'
import { useNavigate } from 'react-router-dom'

interface Props {
  open: boolean
  onClose: () => void
}

export function QuickConnect({ open, onClose }: Props) {
  const [host, setHost] = useState('')
  const [port, setPort] = useState('22')
  const [username, setUsername] = useState('root')
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const fetchConnections = useConnectionStore(s => s.fetchConnections)
  const openTab = useTerminalStore(s => s.openTab)
  const navigate = useNavigate()

  if (!open) return null

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const conn = await api.createConnection({
        name: `${username}@${host}:${port}`,
        host,
        port: parseInt(port),
        username,
        authType: 'password',
        password,
        groupName: 'Quick Connect',
      })
      await fetchConnections()
      openTab(conn.id, conn.name)
      navigate(`/terminal/${conn.id}`)
      onClose()
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-gray-900 rounded-lg border border-gray-700 w-full max-w-sm">
        <div className="flex items-center justify-between p-4 border-b border-gray-700">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Terminal size={16} /> 快速连接
          </h2>
          <button onClick={onClose} className="p-1 hover:bg-gray-700 rounded">
            <X size={16} />
          </button>
        </div>
        <form onSubmit={handleConnect} className="p-4 space-y-3">
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="block text-xs text-gray-400 mb-1">主机</label>
              <input value={host} onChange={e => setHost(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
                placeholder="192.168.1.100" required />
            </div>
            <div className="w-20">
              <label className="block text-xs text-gray-400 mb-1">端口</label>
              <input value={port} onChange={e => setPort(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
                type="number" min={1} max={65535} required />
            </div>
          </div>
          <div>
            <label className="block text-xs text-gray-400 mb-1">用户</label>
            <input value={username} onChange={e => setUsername(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500" required />
          </div>
          <div>
            <label className="block text-xs text-gray-400 mb-1">密码</label>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm focus:outline-none focus:border-blue-500" required />
          </div>
          {error && <p className="text-red-400 text-xs">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose}
              className="px-4 py-2 text-sm text-gray-400 hover:text-gray-200 transition-colors">取消</button>
            <button type="submit" disabled={saving}
              className="px-4 py-2 text-sm bg-blue-600 hover:bg-blue-500 rounded disabled:opacity-50 transition-colors">
              {saving ? '连接中...' : '连接'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Add quick connect button to Sidebar**

In `client/src/components/Sidebar.tsx`, add import:
```tsx
import { QuickConnect } from './QuickConnect'
```

Add state and dialog near the existing ConnectionDialog:
```tsx
const [quickOpen, setQuickOpen] = useState(false)

// In the sidebar header, after the Plus button:
<button onClick={() => setQuickOpen(true)}
  className="p-1 hover:bg-gray-700 rounded transition-colors" title="快速连接">
  <Zap size={16} />
</button>

// Import Zap icon: import { Terminal, Settings, Plus, Search, ChevronDown, ChevronRight, Pin, Zap } from 'lucide-react'

// At bottom, alongside ConnectionDialog:
<QuickConnect open={quickOpen} onClose={() => setQuickOpen(false)} />
```


### Task 4: Command Snippets

**Files:**
- Create: `client/src/components/CommandSnippets.tsx` - snippets panel
- Create: `client/src/stores/snippetStore.ts` - snippets state management
- Modify: `client/src/components/TerminalView.tsx` - add snippets trigger
- Modify: `client/src/components/SettingsPage.tsx` - add snippet management

- [ ] **Step 1: Create snippet store**

Create `client/src/stores/snippetStore.ts`:
```ts
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface Snippet {
  id: string
  name: string
  command: string
  group: string
}

interface SnippetState {
  snippets: Snippet[]
  addSnippet: (snippet: Omit<Snippet, 'id'>) => void
  removeSnippet: (id: string) => void
  updateSnippet: (id: string, data: Partial<Snippet>) => void
}

export const useSnippetStore = create<SnippetState>()(
  persist(
    (set, get) => ({
      snippets: [],
      addSnippet: (snippet) => {
        const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
        set({ snippets: [...get().snippets, { ...snippet, id }] })
      },
      removeSnippet: (id) => set({ snippets: get().snippets.filter(s => s.id !== id) }),
      updateSnippet: (id, data) => set({
        snippets: get().snippets.map(s => s.id === id ? { ...s, ...data } : s)
      }),
    }),
    { name: 'webshell-snippets' }
  )
)
```

- [ ] **Step 2: Create CommandSnippets panel**

Create `client/src/components/CommandSnippets.tsx`:
```tsx
import { useState } from 'react'
import { useSnippetStore, Snippet } from '../stores/snippetStore'
import { Terminal, Copy, Trash2, Plus, X, ChevronDown, ChevronRight } from 'lucide-react'

interface Props {
  onSendCommand: (command: string) => void
}

export function CommandSnippets({ onSendCommand }: Props) {
  const { snippets, addSnippet, removeSnippet } = useSnippetStore()
  const [open, setOpen] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [command, setCommand] = useState('')
  const [group, setGroup] = useState('General')
  const [collapsedGroups, setCollapsed] = useState<Record<string, boolean>>({})

  const grouped = snippets.reduce<Record<string, Snippet[]>>((acc, s) => {
    const g = s.group || 'General'
    if (!acc[g]) acc[g] = []
    acc[g].push(s)
    return acc
  }, {})

  const handleAdd = () => {
    if (!name || !command) return
    addSnippet({ name, command, group })
    setName('')
    setCommand('')
    setShowForm(false)
  }

  return (
    <div className="border-t border-gray-800 bg-gray-900">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 px-3 py-2 text-xs text-gray-400 hover:text-gray-200 w-full"
      >
        {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        <Terminal size={12} /> 命令片段
        <button onClick={(e) => { e.stopPropagation(); setShowForm(true) }}
          className="ml-auto p-0.5 hover:bg-gray-700 rounded">
          <Plus size={12} />
        </button>
      </button>
      {open && (
        <div className="px-2 pb-2 space-y-1 max-h-48 overflow-y-auto">
          {showForm && (
            <div className="bg-gray-800 rounded p-2 space-y-1 mb-2">
              <input value={name} onChange={e => setName(e.target.value)}
                className="w-full bg-gray-700 rounded px-2 py-1 text-xs outline-none" placeholder="名称" />
              <input value={command} onChange={e => setCommand(e.target.value)}
                className="w-full bg-gray-700 rounded px-2 py-1 text-xs font-mono outline-none" placeholder="命令" />
              <div className="flex gap-1 justify-end">
                <button onClick={() => setShowForm(false)}
                  className="px-2 py-0.5 text-xs text-gray-400 hover:text-gray-200">取消</button>
                <button onClick={handleAdd}
                  className="px-2 py-0.5 text-xs bg-blue-600 rounded hover:bg-blue-500">添加</button>
              </div>
            </div>
          )}
          {Object.entries(grouped).map(([g, cmds]) => (
            <div key={g}>
              <button onClick={() => setCollapsed({ ...collapsedGroups, [g]: !collapsedGroups[g] })}
                className="text-xs text-gray-500 px-1 py-0.5 flex items-center gap-1">
                {collapsedGroups[g] ? <ChevronRight size={10} /> : <ChevronDown size={10} />}
                {g}
              </button>
              {!collapsedGroups[g] && cmds.map(s => (
                <div key={s.id} className="flex items-center gap-1 px-2 py-1 hover:bg-gray-800 rounded group">
                  <span className="text-xs text-gray-300 flex-1 truncate font-mono">{s.command}</span>
                  <button onClick={() => onSendCommand(s.command)}
                    className="p-0.5 text-gray-500 hover:text-green-400 opacity-0 group-hover:opacity-100" title="发送">
                    <Copy size={12} />
                  </button>
                  <button onClick={() => removeSnippet(s.id)}
                    className="p-0.5 text-gray-500 hover:text-red-400 opacity-0 group-hover:opacity-100" title="删除">
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          ))}
          {snippets.length === 0 && !showForm && (
            <p className="text-xs text-gray-500 text-center py-2">暂无命令片段</p>
          )}
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 3: Integrate snippets into TerminalView**

In `client/src/components/TerminalView.tsx`, add:
```tsx
import { CommandSnippets } from './CommandSnippets'

// In the return, after the terminal div but before StatusBar, add:
<CommandSnippets onSendCommand={(cmd) => send(cmd + '\n')} />
```

Place it between the terminal container and StatusBar:
```tsx
return (
  <div className="flex-1 flex flex-col overflow-hidden">
    <TabBar />
    <div className="flex-1 relative">
      <div ref={terminalRef} className="absolute inset-0" />
    </div>
    <CommandSnippets onSendCommand={(cmd) => send(cmd + '\n')} />
    <StatusBar />
  </div>
)
```

- [ ] **Step 4: Add snippet management in SettingsPage**

In `client/src/components/SettingsPage.tsx`, add a snippets section after SSH Keys:
```tsx
import { useSnippetStore } from '../stores/snippetStore'

// Inside component:
const { snippets, addSnippet, removeSnippet } = useSnippetStore()
const [snippetName, setSnippetName] = useState('')
const [snippetCmd, setSnippetCmd] = useState('')

// JSX section:
<section className="bg-gray-900 rounded-lg border border-gray-800 p-4">
  <h3 className="text-sm font-medium mb-3">命令片段</h3>
  <div className="space-y-2 mb-4 max-h-48 overflow-y-auto">
    {snippets.map(s => (
      <div key={s.id} className="flex items-center justify-between bg-gray-800 rounded px-3 py-2">
        <div>
          <span className="text-sm block">{s.name}</span>
          <code className="text-xs text-gray-500">{s.command}</code>
        </div>
        <button onClick={() => removeSnippet(s.id)}
          className="p-1 text-gray-500 hover:text-red-400"><Trash2 size={14} /></button>
      </div>
    ))}
  </div>
  <div className="space-y-2">
    <input value={snippetName} onChange={e => setSnippetName(e.target.value)}
      className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm" placeholder="名称" />
    <input value={snippetCmd} onChange={e => setSnippetCmd(e.target.value)}
      className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm font-mono" placeholder="命令内容" />
    <button onClick={() => { addSnippet({ name: snippetName, command: snippetCmd, group: 'General' }); setSnippetName(''); setSnippetCmd('') }}
      disabled={!snippetName || !snippetCmd}
      className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded text-sm disabled:opacity-50">
      添加片段
    </button>
  </div>
</section>
```

Add import for Trash2 if not already imported: `import { Trash2 } from 'lucide-react'`


### Task 5: Connection List UI Enhancements

**Files:**
- Modify: `client/src/components/ConnectionList.tsx` - enhanced list with group headers, status, sorting

- [ ] **Step 1: Rewrite ConnectionList with group headers and enhanced items**

Replace `client/src/components/ConnectionList.tsx` content:
```tsx
import { useConnectionStore } from '../stores/connectionStore'
import { useNavigate } from 'react-router-dom'
import { useTerminalStore } from '../stores/terminalStore'
import { Terminal, Trash2, Plus, Pencil, Pin, Plug, Wifi, WifiOff, Search } from 'lucide-react'
import { useState, useMemo } from 'react'
import { ConnectionDialog } from './ConnectionDialog'
import { api } from '../lib/api'

export function ConnectionList() {
  const connections = useConnectionStore(s => s.connections)
  const deleteConnection = useConnectionStore(s => s.deleteConnection)
  const fetchConnections = useConnectionStore(s => s.fetchConnections)
  const openTab = useTerminalStore(s => s.openTab)
  const navigate = useNavigate()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')

  const filtered = useMemo(() => {
    if (!searchQuery) return connections
    const q = searchQuery.toLowerCase()
    return connections.filter(c =>
      c.name.toLowerCase().includes(q) ||
      c.host.toLowerCase().includes(q) ||
      c.username.toLowerCase().includes(q) ||
      (c.groupName && c.groupName.toLowerCase().includes(q))
    )
  }, [connections, searchQuery])

  const grouped = useMemo(() => {
    const groups: Record<string, typeof filtered> = {}
    const pinned = filtered.filter(c => c.isPinned)
    const unpinned = filtered.filter(c => !c.isPinned)
    if (pinned.length > 0) groups['📌 置顶'] = pinned
    for (const conn of unpinned) {
      const g = conn.groupName || 'Default'
      if (!groups[g]) groups[g] = []
      groups[g].push(conn)
    }
    for (const g of Object.keys(groups)) {
      groups[g].sort((a, b) => a.name.localeCompare(b.name))
    }
    return groups
  }, [filtered])

  const handleConnect = (conn: typeof connections[0]) => {
    openTab(conn.id, conn.name)
    navigate(`/terminal/${conn.id}`)
  }

  return (
    <div className="flex-1 p-6 overflow-y-auto">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">连接管理</h2>
          <button onClick={() => { setEditId(null); setDialogOpen(true) }}
            className="flex items-center gap-2 px-3 py-2 bg-blue-600 hover:bg-blue-500 rounded text-sm transition-colors">
            <Plus size={14} /> 新建连接
          </button>
        </div>

        {/* Search */}
        <div className="relative mb-4">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
            className="w-full bg-gray-900 border border-gray-800 rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-blue-500"
            placeholder="搜索连接..." />
        </div>

        {connections.length === 0 && !searchQuery && (
          <div className="text-center py-16 text-gray-500">
            <Terminal size={48} className="mx-auto mb-4 opacity-30" />
            <p className="mb-4">还没有任何连接</p>
            <button onClick={() => { setEditId(null); setDialogOpen(true) }}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded text-sm transition-colors">
              添加第一个连接
            </button>
          </div>
        )}

        {connections.length > 0 && Object.keys(grouped).length === 0 && (
          <div className="text-center py-8 text-gray-500 text-sm">没有匹配的连接</div>
        )}

        <div className="space-y-4">
          {Object.entries(grouped).map(([groupName, conns]) => (
            <div key={groupName}>
              <h3 className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-2">{groupName}</h3>
              <div className="space-y-1">
                {conns.map(conn => (
                  <div key={conn.id}
                    className="flex items-center justify-between p-3 bg-gray-900 rounded-lg border border-gray-800 hover:border-gray-700 transition-colors group"
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      {conn.isPinned && <Pin size={14} className="text-blue-400 shrink-0" />}
                      <Terminal size={18} className="text-gray-400 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{conn.name}</p>
                        <p className="text-xs text-gray-500 truncate">{conn.username}@{conn.host}:{conn.port}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 ml-2">
                      <button onClick={() => handleConnect(conn)}
                        className="px-3 py-1.5 text-xs bg-gray-800 hover:bg-gray-700 rounded transition-colors">连接</button>
                      <button onClick={async () => {
                        await api.updateConnection(conn.id, { ...conn as any, isPinned: !conn.isPinned })
                        fetchConnections()
                      }}
                        className={`p-1.5 ${conn.isPinned ? 'text-blue-400' : 'text-gray-500 hover:text-blue-400'} opacity-0 group-hover:opacity-100 transition-all`}
                        title={conn.isPinned ? '取消置顶' : '置顶'}>
                        <Pin size={14} />
                      </button>
                      <button onClick={() => { setEditId(conn.id); setDialogOpen(true) }}
                        className="p-1.5 text-gray-500 hover:text-blue-400 opacity-0 group-hover:opacity-100 transition-all" title="编辑">
                        <Pencil size={14} />
                      </button>
                      <button onClick={() => deleteConnection(conn.id)}
                        className="p-1.5 text-gray-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all" title="删除">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <ConnectionDialog open={dialogOpen} editId={editId} onClose={() => { setDialogOpen(false); setEditId(null) }} />
    </div>
  )
}
```


### Task 6: Export/Import Connections

**Files:**
- Add: `server/src/routes/connections.ts` - POST /api/connections/export, POST /api/connections/import
- Modify: `client/src/lib/api.ts` - add export/import methods
- Modify: `client/src/components/SettingsPage.tsx` - add export/import UI

- [ ] **Step 1: Add export/import API endpoints**

In `server/src/routes/connections.ts`, add before the return router:
```ts
// Export all connections
router.post('/export', (_req, res) => {
  const rows = db.select().from(schema.connections).all()
  res.json({ version: 1, exportedAt: new Date().toISOString(), connections: rows })
})

// Import connections
router.post('/import', (req, res) => {
  const data = req.body
  if (!data.connections || !Array.isArray(data.connections)) {
    res.status(400).json({ error: 'Invalid format' })
    return
  }
  let imported = 0
  for (const conn of data.connections) {
    const existing = db.select().from(schema.connections).where(eq(schema.connections.id, conn.id)).get()
    if (!existing) {
      db.insert(schema.connections).values({
        id: conn.id,
        name: conn.name,
        host: conn.host,
        port: conn.port || 22,
        username: conn.username,
        authType: conn.authType || 'password',
        keyId: conn.authType === 'key' ? conn.keyId : null,
        passwordEncrypted: conn.passwordEncrypted || null,
        groupName: conn.groupName || 'Default',
        isPinned: conn.isPinned ? 1 : 0,
        sortOrder: conn.sortOrder || 0,
        groupColor: conn.groupColor || null,
        groupIcon: conn.groupIcon || null,
        createdAt: conn.createdAt,
        updatedAt: conn.updatedAt,
      }).run()
      imported++
    }
  }
  res.json({ imported, skipped: data.connections.length - imported })
})
```

- [ ] **Step 2: Add API client methods**

In `client/src/lib/api.ts`, add:
```ts
export const api = {
  // ... existing

  // Export/Import
  exportConnections: () => request<any>('/connections/export', { method: 'POST' }),
  importConnections: (data: any) =>
    request<{ imported: number; skipped: number }>('/connections/import', { method: 'POST', body: JSON.stringify(data) }),
}
```

- [ ] **Step 3: Add export/import UI to SettingsPage**

In `client/src/components/SettingsPage.tsx`, add after the SSH Keys section:
```tsx
<section className="bg-gray-900 rounded-lg border border-gray-800 p-4">
  <h3 className="text-sm font-medium mb-3">数据管理</h3>
  <div className="flex gap-2">
    <button onClick={async () => {
      try {
        const data = await api.exportConnections()
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url; a.download = `webshell-backup-${new Date().toISOString().slice(0,10)}.json`
        a.click(); URL.revokeObjectURL(url)
      } catch (e: any) { alert('导出失败: ' + e.message) }
    }} className="px-4 py-2 bg-gray-800 hover:bg-gray-700 rounded text-sm transition-colors">
      导出连接
    </button>
    <button onClick={() => {
      const input = document.createElement('input')
      input.type = 'file'; input.accept = '.json'
      input.onchange = async (e: any) => {
        try {
          const text = await e.target.files[0].text()
          const data = JSON.parse(text)
          const result = await api.importConnections(data)
          alert(`导入完成: ${result.imported} 条导入, ${result.skipped} 条跳过`)
          fetchConnections()
        } catch (e: any) { alert('导入失败: ' + e.message) }
      }
      input.click()
    }} className="px-4 py-2 bg-gray-800 hover:bg-gray-700 rounded text-sm transition-colors">
      导入连接
    </button>
  </div>
</section>
```

Add `fetchConnections` import from connection store if not already imported.

---

## Self-Review

**Coverage check:**
- Task 1: Connection groups, collapsible tree, pin/favorite, search filter, sorting ✅
- Task 2: Multiple terminal themes (6 themes) ✅
- Task 3: Quick connect dialog ✅
- Task 4: Command snippets with groups, send to terminal ✅
- Task 5: Enhanced connection list with groups, search, pin ✅
- Task 6: Export/import connections ✅

**Not included** (scope-managed for this phase):
- Split-screen terminal (requires significant xterm.js refactoring)
- Multi-exec (requires backend broadcast architecture)
- SFTP file browser (requires sftp protocol implementation)
- Server monitoring (requires agent or SSH command parsing)
- SSH tunnel management (requires ssh2 tunnel API)

These advanced features should be planned as a separate phase.
