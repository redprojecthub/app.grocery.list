import { useCallback, useEffect, useState } from 'react'
import { Archive, ReceiptText, ShoppingBasket } from 'lucide-react'
import { api, type GroceryList, type Item, type ItemInput } from './lib/api'
import { ShopView, type Selection } from './components/ShopView'
import { ItemsView } from './components/ItemsView'
import { ListsView } from './components/ListsView'

type Tab = 'shop' | 'items' | 'lists'
const TABS: { id: Tab; label: string; icon: typeof ShoppingBasket; title: string; kicker: string }[] = [
  { id: 'shop', label: 'Shop', icon: ShoppingBasket, title: 'What do we need today?', kicker: 'Plan a trip' },
  { id: 'items', label: 'Items', icon: Archive, title: 'Your grocery items', kicker: 'Catalog' },
  { id: 'lists', label: 'Saved', icon: ReceiptText, title: 'Saved lists', kicker: 'History' },
]

export default function App() {
  const [tab, setTab] = useState<Tab>('shop')
  const [items, setItems] = useState<Item[]>([])
  const [lists, setLists] = useState<GroceryList[]>([])
  const [loadingItems, setLoadingItems] = useState(true)
  const [loadingLists, setLoadingLists] = useState(true)
  const [selection, setSelection] = useState<Selection>({})
  const [toast, setToast] = useState<{ msg: string; error?: boolean } | null>(null)

  const notify = useCallback((msg: string, error = false) => {
    setToast({ msg, error })
    window.setTimeout(() => setToast(null), 3200)
  }, [])

  useEffect(() => {
    api
      .listItems()
      .then(setItems)
      .catch((e) => notify(`Couldn't load items: ${e.message}`, true))
      .finally(() => setLoadingItems(false))
    api
      .listLists()
      .then(setLists)
      .catch((e) => notify(`Couldn't load saved lists: ${e.message}`, true))
      .finally(() => setLoadingLists(false))
  }, [notify])

  const sortByName = (xs: Item[]) => [...xs].sort((a, b) => a.name.localeCompare(b.name))

  const createItem = async (input: ItemInput) => {
    const item = await api.createItem(input)
    setItems((xs) => sortByName([...xs, item]))
    notify('Item added')
  }
  const updateItem = async (id: string, input: ItemInput) => {
    const item = await api.updateItem(id, input)
    setItems((xs) => sortByName(xs.map((x) => (x.id === id ? item : x))))
    notify('Item updated')
  }
  const deleteItem = async (id: string) => {
    try {
      await api.deleteItem(id)
      setItems((xs) => xs.filter((x) => x.id !== id))
      setSelection(({ [id]: _, ...rest }) => rest)
      notify('Item removed')
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Delete failed', true)
    }
  }
  const saveList = async (name: string) => {
    const entries = items
      .filter((i) => i.id in selection && Number(selection[i.id]) > 0)
      .map((i) => ({ itemId: i.id, name: i.name, price: i.price, quantity: Number(selection[i.id]) }))
    const list = await api.saveList(name, entries)
    setLists((ls) => [list, ...ls])
    setSelection({})
    notify(`Saved “${list.name}”`)
  }
  const deleteList = async (id: string) => {
    try {
      await api.deleteList(id)
      setLists((ls) => ls.filter((l) => l.id !== id))
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Delete failed', true)
    }
  }

  const current = TABS.find((t) => t.id === tab)!

  return (
    <div className="min-h-screen pb-40 lg:pb-12">
      <header className="border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-leaf text-white">
              <ShoppingBasket size={19} />
            </span>
            <span className="font-display text-xl font-semibold tracking-tight">Basket</span>
          </div>
          <nav className="hidden gap-1 rounded-full bg-card p-1 ring-1 ring-line md:flex">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${
                  tab === t.id ? 'bg-ink text-white' : 'text-muted hover:text-ink'
                }`}
              >
                <t.icon size={16} /> {t.label}
                {t.id === 'lists' && lists.length > 0 && (
                  <span className={`text-xs ${tab === t.id ? 'text-white/60' : 'text-muted'}`}>{lists.length}</span>
                )}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 sm:pt-10">
        <div className="mb-6 sm:mb-8">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-tomato">{current.kicker}</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight sm:text-5xl">{current.title}</h1>
        </div>
        {tab === 'shop' && (
          <ShopView
            items={items}
            loading={loadingItems}
            selection={selection}
            setSelection={setSelection}
            onSave={saveList}
            onGoToItems={() => setTab('items')}
          />
        )}
        {tab === 'items' && (
          <ItemsView
            items={items}
            loading={loadingItems}
            onCreate={createItem}
            onUpdate={updateItem}
            onDelete={deleteItem}
          />
        )}
        {tab === 'lists' && <ListsView lists={lists} loading={loadingLists} onDelete={deleteList} />}
      </main>

      {/* Mobile tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex h-[68px] border-t border-line bg-card/95 backdrop-blur md:hidden">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex flex-1 flex-col items-center justify-center gap-1 text-xs font-semibold ${
              tab === t.id ? 'text-leaf' : 'text-muted'
            }`}
          >
            <t.icon size={21} strokeWidth={tab === t.id ? 2.4 : 1.8} />
            {t.label}
          </button>
        ))}
      </nav>

      {toast && (
        <div
          className={`fixed left-1/2 top-4 z-[60] -translate-x-1/2 rounded-full px-5 py-2.5 text-sm font-semibold text-white shadow-lg ${
            toast.error ? 'bg-tomato' : 'bg-ink'
          }`}
          role="status"
        >
          {toast.msg}
        </div>
      )}
    </div>
  )
}
