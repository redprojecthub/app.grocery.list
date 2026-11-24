import { projectId, publicAnonKey } from '../../utils/supabase/info'

const BASE = `https://${projectId}.supabase.co/functions/v1/make-server-4d3f1602`

export type Photo = { path: string; url: string }
export type Item = {
  id: string
  name: string
  price: number
  /** Main photo URL, or null when the item has no photo. */
  imageUrl: string | null
  photos: string[]
  photoUrls: Photo[]
  createdAt: string
}
export type ListEntry = { itemId: string; name: string; price: number; quantity: number; imageUrl?: string | null }
export type GroceryList = { id: string; name: string; entries: ListEntry[]; total: number; createdAt: string }
export type ItemInput = { name: string; price: number; photos: string[] }

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { Authorization: `Bearer ${publicAnonKey}` }
  if (init.body && !(init.body instanceof FormData)) headers['Content-Type'] = 'application/json'
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, { ...init, headers })
  } catch {
    // Network/CORS failure: usually the Supabase edge function isn't deployed or reachable.
    throw new Error('Cannot reach the server. Make sure the Supabase edge function is deployed.')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`)
  return data as T
}

export const api = {
  listItems: () => request<{ items: Item[] }>('/items').then((r) => r.items),
  createItem: (input: ItemInput) =>
    request<{ item: Item }>('/items', { method: 'POST', body: JSON.stringify(input) }).then((r) => r.item),
  updateItem: (id: string, input: ItemInput) =>
    request<{ item: Item }>(`/items/${id}`, { method: 'PUT', body: JSON.stringify(input) }).then((r) => r.item),
  deleteItem: (id: string) => request(`/items/${id}`, { method: 'DELETE' }),
  uploadPhoto: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<Photo>('/upload', { method: 'POST', body: form })
  },
  listLists: () => request<{ lists: GroceryList[] }>('/lists').then((r) => r.lists),
  saveList: (name: string, entries: ListEntry[]) =>
    request<{ list: GroceryList }>('/lists', { method: 'POST', body: JSON.stringify({ name, entries }) }).then(
      (r) => r.list,
    ),
  deleteList: (id: string) => request(`/lists/${id}`, { method: 'DELETE' }),
}

const peso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', minimumFractionDigits: 2 })
export const formatPeso = (n: number) => peso.format(n || 0)
