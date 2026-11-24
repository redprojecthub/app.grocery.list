import { useState } from 'react'
import { ChevronDown, Loader2, ReceiptText, Trash2 } from 'lucide-react'
import { formatPeso, type GroceryList } from '../lib/api'

export function ListsView({
  lists,
  loading,
  onDelete,
}: {
  lists: GroceryList[]
  loading: boolean
  onDelete: (id: string) => Promise<void>
}) {
  const [open, setOpen] = useState<string | null>(null)

  if (loading)
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="animate-spin text-leaf" />
      </div>
    )

  if (!lists.length)
    return (
      <div className="mx-auto max-w-sm py-24 text-center">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-leaf-soft text-leaf">
          <ReceiptText size={28} />
        </div>
        <h2 className="font-display text-2xl font-semibold">No saved lists yet</h2>
        <p className="mt-2 text-muted">Build a trip on the Shop tab and save it to see it here.</p>
      </div>
    )

  return (
    <ul className="mx-auto max-w-3xl space-y-3">
      {lists.map((list) => {
        const isOpen = open === list.id
        return (
          <li key={list.id} className="overflow-hidden rounded-2xl bg-card ring-1 ring-line">
            <button
              onClick={() => setOpen(isOpen ? null : list.id)}
              className="flex w-full items-center gap-4 px-5 py-4 text-left"
              aria-expanded={isOpen}
            >
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-lg font-semibold">{list.name}</h3>
                <p className="text-sm text-muted">
                  {new Date(list.createdAt).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })}{' '}
                  · {list.entries.length} item{list.entries.length === 1 ? '' : 's'}
                </p>
              </div>
              <span className="font-display text-xl font-semibold text-leaf sm:text-2xl">{formatPeso(list.total)}</span>
              <ChevronDown size={18} className={`text-muted transition ${isOpen ? 'rotate-180' : ''}`} />
            </button>
            {isOpen && (
              <div className="border-t border-dashed border-line bg-paper/50 px-5 py-4">
                <table className="w-full text-sm">
                  <tbody>
                    {list.entries.map((e, i) => (
                      <tr key={`${e.itemId}-${i}`}>
                        <td className="py-1.5">{e.name}</td>
                        <td className="py-1.5 text-right text-muted">
                          {e.quantity} × {formatPeso(e.price)}
                        </td>
                        <td className="w-28 py-1.5 text-right font-semibold">{formatPeso(e.price * e.quantity)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
                  <button
                    onClick={() => confirm(`Delete “${list.name}”?`) && onDelete(list.id)}
                    className="flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-tomato"
                  >
                    <Trash2 size={15} /> Delete list
                  </button>
                  <span className="font-bold">Total {formatPeso(list.total)}</span>
                </div>
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
