import { useState } from 'react'
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { formatPeso, type Item, type ItemInput } from '../lib/api'
import { ItemFormModal } from './ItemFormModal'
import { ItemThumb } from './ItemThumb'

export function ItemsView({
  items,
  loading,
  onCreate,
  onUpdate,
  onDelete,
}: {
  items: Item[]
  loading: boolean
  onCreate: (input: ItemInput) => Promise<void>
  onUpdate: (id: string, input: ItemInput) => Promise<void>
  onDelete: (id: string) => Promise<void>
}) {
  const [editing, setEditing] = useState<Item | null | 'new'>(null)
  const [deleting, setDeleting] = useState<string | null>(null)

  async function remove(item: Item) {
    if (!confirm(`Remove “${item.name}” from your items?`)) return
    setDeleting(item.id)
    try {
      await onDelete(item.id)
    } finally {
      setDeleting(null)
    }
  }

  return (
    <div>
      <div className="mb-6 flex items-end justify-between gap-4">
        <p className="text-muted">
          {items.length} item{items.length === 1 ? '' : 's'} in your catalog
        </p>
        <button
          onClick={() => setEditing('new')}
          className="flex items-center gap-2 rounded-full bg-leaf px-5 py-3 font-semibold text-white shadow-md shadow-leaf/20 transition hover:bg-leaf/90"
        >
          <Plus size={18} /> New item
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-24">
          <Loader2 className="animate-spin text-leaf" />
        </div>
      ) : items.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-4 rounded-2xl bg-card p-3 ring-1 ring-line">
              <ItemThumb item={item} className="h-16 w-16 shrink-0 rounded-xl sm:h-20 sm:w-20" />
              <div className="min-w-0 flex-1">
                <h3 className="truncate font-semibold">{item.name}</h3>
                <p className="font-display text-lg font-semibold text-leaf">{formatPeso(item.price)}</p>
                <p className="text-xs text-muted">
                  {item.photoUrls.length} photo{item.photoUrls.length === 1 ? '' : 's'}
                </p>
              </div>
              <div className="flex gap-1">
                <button
                  onClick={() => setEditing(item)}
                  className="rounded-full p-2.5 text-muted transition hover:bg-paper hover:text-ink"
                  aria-label={`Edit ${item.name}`}
                >
                  <Pencil size={17} />
                </button>
                <button
                  onClick={() => remove(item)}
                  disabled={deleting === item.id}
                  className="rounded-full p-2.5 text-muted transition hover:bg-tomato/10 hover:text-tomato"
                  aria-label={`Delete ${item.name}`}
                >
                  {deleting === item.id ? <Loader2 size={17} className="animate-spin" /> : <Trash2 size={17} />}
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="rounded-3xl border-2 border-dashed border-line py-20 text-center">
          <p className="font-display text-xl font-semibold">No items yet</p>
          <p className="mt-1 text-muted">Add the groceries you buy often, with photos and prices.</p>
        </div>
      )}

      {editing && (
        <ItemFormModal
          item={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSubmit={(input) => (editing === 'new' ? onCreate(input) : onUpdate(editing.id, input))}
        />
      )}
    </div>
  )
}
