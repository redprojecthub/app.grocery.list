import { ShoppingBasket } from 'lucide-react'
import type { Item } from '../lib/api'

export function ItemThumb({
  item,
  className = '',
  fit = 'cover',
  bgClassName = 'bg-leaf-soft',
}: {
  item: Item
  className?: string
  /** 'contain' shows the whole photo inside the frame; 'cover' crops to fill it. */
  fit?: 'cover' | 'contain'
  /** Background color class for the frame. */
  bgClassName?: string
}) {
  const url = item.photoUrls[0]?.url
  return (
    <div className={`overflow-hidden ${bgClassName} ${className}`}>
      {url ? (
        <img src={url} alt={item.name} className={`h-full w-full ${fit === 'contain' ? 'object-contain' : 'object-cover'}`} loading="lazy" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-leaf/50">
          <ShoppingBasket size={28} strokeWidth={1.5} />
        </div>
      )}
    </div>
  )
}
