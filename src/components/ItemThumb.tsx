import { ShoppingBasket } from 'lucide-react'
import type { Item } from '../lib/api'

export function ItemThumb({ item, className = '' }: { item: Item; className?: string }) {
  const url = item.photoUrls[0]?.url
  return (
    <div className={`overflow-hidden bg-leaf-soft ${className}`}>
      {url ? (
        <img src={url} alt={item.name} className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-leaf/50">
          <ShoppingBasket size={28} strokeWidth={1.5} />
        </div>
      )}
    </div>
  )
}
