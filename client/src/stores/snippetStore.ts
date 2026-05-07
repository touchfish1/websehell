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
