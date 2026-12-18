import type { Piece } from './stylist.ts'

// This built-in photo shows two garments. A shopper's similarly named
// jacket, uploaded photo, or starter basic occupies only its own slot.
export const bundledTop = (p: Piece) => p.id === 'suede' && !p.photo && !p.template

export function hasOutfitBase(items: readonly Piece[]) {
  return (
    items.some((p) => p.category === 'Dresses') ||
    (items.some((p) => p.category === 'Tops' || bundledTop(p)) &&
      items.some((p) => p.category === 'Bottoms'))
  )
}

export const completeOutfit = (pieces: readonly Piece[]) =>
  hasOutfitBase(pieces) && pieces.some((p) => p.category === 'Shoes')
