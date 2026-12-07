//using camera camera and gallery to upload photos

import { useRef, useState } from 'react'
import { ImagePlus, Loader2, Trash2 } from 'lucide-react'
import { api, type Item, type ItemInput, type Photo } from '../lib/api'
import { Modal } from './Modal'
import { optimizeImage } from '../lib/image'

export function ItemFormModal({
  item,
  onClose,
  onSubmit,
}: {
  item: Item | null
  onClose: () => void
  onSubmit: (input: ItemInput) => Promise<void>
}) {
  const [name, setName] = useState(item?.name ?? '')
  const [price, setPrice] = useState(item ? String(item.price) : '')
  const [photos, setPhotos] = useState<Photo[]>(item?.photoUrls ?? [])
  const [uploading, setUploading] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return
    setError('')
    const list = Array.from(files)
    setUploading((n) => n + list.length)
    await Promise.all(
      list.map(async (file) => {
        try {
          const photo = await api.uploadPhoto(await optimizeImage(file))
          setPhotos((p) => [...p, photo])
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Upload failed')
        } finally {
          setUploading((n) => n - 1)
        }
      }),
    )
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const priceNum = Number(price)
    if (!name.trim()) return setError('Please enter an item name.')
    if (!price || !Number.isFinite(priceNum) || priceNum < 0) return setError('Please enter a valid price.')
    setSaving(true)
    setError('')
    try {
      await onSubmit({ name: name.trim(), price: priceNum, photos: photos.map((p) => p.path) })
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save item')
      setSaving(false)
    }
  }

  return (
    <Modal title={item ? 'Edit item' : 'New item'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold">Name</span>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Jasmine rice, 5kg"
            className="w-full rounded-xl border border-line bg-white px-4 py-3 outline-none transition focus:border-leaf focus:ring-4 focus:ring-leaf/10"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold">Price</span>
          <div className="flex items-center rounded-xl border border-line bg-white transition focus-within:border-leaf focus-within:ring-4 focus-within:ring-leaf/10">
            <span className="pl-4 font-display text-lg text-muted">₱</span>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="0.00"
              className="w-full bg-transparent px-3 py-3 outline-none"
            />
          </div>
        </label>
        <div>
          <span className="mb-1.5 block text-sm font-semibold">Photos</span>
          <div className="grid grid-cols-4 gap-2">
            {photos.map((p) => (
              <div key={p.path} className="group relative aspect-square overflow-hidden rounded-xl bg-paper">
                <img src={p.url} alt="" className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => setPhotos((ps) => ps.filter((x) => x.path !== p.path))}
                  className="absolute right-1 top-1 rounded-full bg-ink/70 p-1.5 text-white opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100"
                  aria-label="Remove photo"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            {Array.from({ length: uploading }).map((_, i) => (
              <div key={`u${i}`} className="flex aspect-square items-center justify-center rounded-xl bg-paper text-muted">
                <Loader2 size={20} className="animate-spin" />
              </div>
            ))}
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line text-xs font-semibold text-muted transition hover:border-leaf hover:text-leaf"
            >
              <ImagePlus size={20} />
              Add
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              handleFiles(e.target.files)
              e.target.value = ''
            }}
          />
        </div>
        {error && <p className="rounded-xl bg-tomato/10 px-4 py-3 text-sm font-medium text-tomato">{error}</p>}
        <div className="flex gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-full border border-line py-3 font-semibold transition hover:bg-paper"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || uploading > 0}
            className="flex flex-1 items-center justify-center gap-2 rounded-full bg-leaf py-3 font-semibold text-white transition hover:bg-leaf/90 disabled:opacity-50"
          >
            {saving && <Loader2 size={16} className="animate-spin" />}
            {item ? 'Save changes' : 'Add item'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
