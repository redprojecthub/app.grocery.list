import { useMemo, useState } from 'react'
import { Check, Loader2, Minus, Plus, Search, ShoppingBasket, X } from 'lucide-react'
import { formatPeso, type Item } from '../lib/api'
import { ItemThumb } from './ItemThumb'
import { Modal } from './Modal'

export type Selection = Record<string, string> // itemId -> quantity (as typed)

const qtyOf = (s: string | undefined) => {
  const n = Number(s)
  return Number.isFinite(n) && n > 0 ? n : 0
}

export function ShopView({
  items,
  loading,
  selection,
  setSelection,
  onSave,
  onGoToItems,
}: {
  items: Item[]
  loading: boolean
  selection: Selection
  setSelection: React.Dispatch<React.SetStateAction<Selection>>
  onSave: (name: string) => Promise<void>
  onGoToItems: () => void
}) {
  const [query, setQuery] = useState('')
  const [reviewOpen, setReviewOpen] = useState(false)

  const filtered = items.filter((i) => i.name.toLowerCase().includes(query.trim().toLowerCase()))
  const selected = useMemo(() => items.filter((i) => i.id in selection), [items, selection])
  const total = selected.reduce((s, i) => s + i.price * qtyOf(selection[i.id]), 0)

  const toggle = (id: string) =>
    setSelection((s) => {
      const next = { ...s }
      if (id in next) delete next[id]
      else next[id] = '1'
      return next
    })
  const setQty = (id: string, v: string) => setSelection((s) => ({ ...s, [id]: v }))
  const step = (id: string, d: number) =>
    setSelection((s) => ({ ...s, [id]: String(Math.max(1, Math.round((qtyOf(s[id]) + d) * 100) / 100)) }))

  if (loading) return <Centered><Loader2 className="animate-spin text-leaf" /></Centered>

  if (!items.length)
    return (
      <Centered>
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-leaf-soft text-leaf">
          <ShoppingBasket size={28} />
        </div>
        <h2 className="font-display text-2xl font-semibold">Your pantry is empty</h2>
        <p className="mt-2 text-muted">Add grocery items with their price, then pick them here to build a list.</p>
        <button onClick={onGoToItems} className="mt-6 rounded-full bg-leaf px-6 py-3 font-semibold text-white">
          Add your first item
        </button>
      </Centered>
    )

  const summary = (
    <Summary
      selected={selected}
      selection={selection}
      total={total}
      onRemove={toggle}
      onClear={() => setSelection({})}
      onSave={async (name) => {
        await onSave(name)
        setReviewOpen(false)
      }}
    />
  )

  return (
    <div className="lg:grid lg:grid-cols-[1fr_380px] lg:gap-8">
      <section>
        <div className="mb-5 flex items-center gap-3 rounded-full border border-line bg-card px-5 py-3 focus-within:border-leaf">
          <Search size={18} className="text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search items"
            className="w-full bg-transparent outline-none"
          />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
          {filtered.map((item) => {
            const isSel = item.id in selection
            const q = selection[item.id]
            return (
              <article
                key={item.id}
                className={`group relative flex flex-col overflow-hidden rounded-2xl bg-card transition ${
                  isSel ? 'ring-2 ring-leaf shadow-lg shadow-leaf/10' : 'ring-1 ring-line hover:shadow-md'
                }`}
              >
                <button onClick={() => toggle(item.id)} className="text-left" aria-pressed={isSel}>
                  <div className="relative">
                    <ItemThumb item={item} className="aspect-[4/3]" fit="contain" bgClassName="bg-white" />
                    <span
                      className={`absolute left-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full border-2 transition ${
                        isSel ? 'border-leaf bg-leaf text-white' : 'border-white bg-white/70 text-transparent'
                      }`}
                    >
                      <Check size={15} strokeWidth={3} />
                    </span>
                    {item.photoUrls.length > 1 && (
                      <span className="absolute bottom-2 right-2 rounded-full bg-ink/60 px-2 py-0.5 text-[11px] font-semibold text-white">
                        {item.photoUrls.length} photos
                      </span>
                    )}
                  </div>
                  <div className="px-3.5 pb-3 pt-3">
                    <h3 className="line-clamp-2 font-semibold leading-snug">{item.name}</h3>
                    <p className="mt-1 font-display text-lg font-semibold text-leaf">{formatPeso(item.price)}</p>
                  </div>
                </button>
                {isSel && (
                  <div className="mt-auto border-t border-line px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        onClick={() => step(item.id, -1)}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-paper transition hover:bg-line"
                        aria-label="Decrease quantity"
                      >
                        <Minus size={14} />
                      </button>
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="any"
                        value={q}
                        onChange={(e) => setQty(item.id, e.target.value)}
                        className="w-full min-w-0 rounded-lg bg-transparent text-center font-bold outline-none focus:bg-paper"
                        aria-label={`Quantity of ${item.name}`}
                      />
                      <button
                        onClick={() => step(item.id, 1)}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-leaf text-white transition hover:bg-leaf/90"
                        aria-label="Increase quantity"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                    <p className="mt-1.5 text-center text-xs text-muted">
                      = <span className="font-semibold text-ink">{formatPeso(item.price * qtyOf(q))}</span>
                    </p>
                  </div>
                )}
              </article>
            )
          })}
        </div>
        {!filtered.length && <p className="py-16 text-center text-muted">No items match “{query}”.</p>}
      </section>

      <aside className="hidden lg:block">
        <div className="sticky top-6 rounded-3xl bg-card p-6 ring-1 ring-line">{summary}</div>
      </aside>

      {/* Mobile total bar */}
      <div className="fixed inset-x-0 bottom-[68px] z-30 px-3 pb-3 md:bottom-0 lg:hidden">
        <button
          onClick={() => setReviewOpen(true)}
          className="flex w-full items-center justify-between rounded-2xl bg-ink px-5 py-3.5 text-left text-white shadow-xl"
        >
          <span>
            <span className="block text-xs text-white/60">
              {selected.length} item{selected.length === 1 ? '' : 's'} selected
            </span>
            <span className="font-display text-xl font-semibold">{formatPeso(total)}</span>
          </span>
          <span className="rounded-full bg-white px-4 py-2 text-sm font-bold text-ink">Review & save</span>
        </button>
      </div>
      {reviewOpen && (
        <Modal title="Your list" onClose={() => setReviewOpen(false)}>
          {summary}
        </Modal>
      )}
    </div>
  )
}

function Summary({
  selected,
  selection,
  total,
  onRemove,
  onClear,
  onSave,
}: {
  selected: Item[]
  selection: Selection
  total: number
  onRemove: (id: string) => void
  onClear: () => void
  onSave: (name: string) => Promise<void>
}) {
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const valid = selected.filter((i) => qtyOf(selection[i.id]) > 0)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError('Give your list a name.')
    if (!valid.length) return setError('Select at least one item with a quantity.')
    setSaving(true)
    setError('')
    try {
      await onSave(name.trim())
      setName('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save list')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="hidden font-display text-xl font-semibold lg:block">This trip</h2>
        {selected.length > 0 && (
          <button onClick={onClear} className="ml-auto text-sm font-semibold text-muted hover:text-tomato">
            Clear all
          </button>
        )}
      </div>
      {selected.length ? (
        <ul className="max-h-[40vh] divide-y divide-line overflow-y-auto">
          {selected.map((i) => {
            const q = qtyOf(selection[i.id])
            return (
              <li key={i.id} className="flex items-center gap-3 py-2.5">
                <ItemThumb item={i} className="h-10 w-10 shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{i.name}</p>
                  <p className="text-xs text-muted">
                    {q} × {formatPeso(i.price)}
                  </p>
                </div>
                <span className="text-sm font-bold">{formatPeso(i.price * q)}</span>
                <button onClick={() => onRemove(i.id)} className="text-muted hover:text-tomato" aria-label={`Remove ${i.name}`}>
                  <X size={16} />
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="rounded-2xl bg-paper px-4 py-8 text-center text-sm text-muted">
          Tap items to add them to this trip.
        </p>
      )}
      <div className="mt-4 flex items-end justify-between border-t border-dashed border-line pt-4">
        <span className="text-sm font-semibold text-muted">Total</span>
        <span className="font-display text-3xl font-semibold text-leaf">{formatPeso(total)}</span>
      </div>
      <form onSubmit={save} className="mt-5 space-y-3">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="List name, e.g. Weekly groceries"
          className="w-full rounded-xl border border-line bg-white px-4 py-3 outline-none transition focus:border-leaf focus:ring-4 focus:ring-leaf/10"
        />
        {error && <p className="text-sm font-medium text-tomato">{error}</p>}
        <button
          type="submit"
          disabled={saving}
          className="flex w-full items-center justify-center gap-2 rounded-full bg-leaf py-3.5 font-semibold text-white transition hover:bg-leaf/90 disabled:opacity-50"
        >
          {saving && <Loader2 size={16} className="animate-spin" />}
          Save grocery list
        </button>
      </form>
    </div>
  )
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-sm py-24 text-center">{children}</div>
}
