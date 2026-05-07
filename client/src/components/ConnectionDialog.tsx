import { SSHConnectionForm } from './SSHConnectionForm'
import { X } from 'lucide-react'

interface Props {
  open: boolean
  onClose: () => void
  editId?: string | null
}

export function ConnectionDialog({ open, onClose, editId }: Props) {
  if (!open) return null

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-gray-900 rounded-lg border border-gray-700 w-full max-w-md">
        <div className="flex items-center justify-between p-4 border-b border-gray-700">
          <h2 className="text-sm font-semibold">{editId ? '编辑连接' : '新建连接'}</h2>
          <button onClick={onClose} className="p-1 hover:bg-gray-700 rounded">
            <X size={16} />
          </button>
        </div>
        <div className="p-4">
          <SSHConnectionForm editId={editId} onClose={onClose} />
        </div>
      </div>
    </div>
  )
}
