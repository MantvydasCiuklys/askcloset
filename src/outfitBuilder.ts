import { hasOutfitBase } from './outfitBase.ts'
import type { Category, Piece } from './stylist.ts'

// An outfit holds one piece of each kind, and a dress stands in for a top and bottoms.
function clash(a: Category, b: Category) {
  if (a === b) return true
  const separate = (c: Category) => c === 'Tops' || c === 'Bottoms'
  return (a === 'Dresses' && separate(b)) || (b === 'Dresses' && separate(a))
}

export const withoutRivals = (outfit: Piece[], category: Category) =>
  outfit.filter((p) => !clash(p.category, category))

// Picking a second pair of shoes changes the shoes. Tapping a piece again takes it out.
export function togglePiece(outfit: Piece[], piece: Piece): Piece[] {
  if (outfit.some((p) => p.id === piece.id)) return outfit.filter((p) => p.id !== piece.id)
  return [...withoutRivals(outfit, piece.category), piece]
}

export function nextStep(outfit: Piece[]): { label: string; category: Category } | undefined {
  const has = (category: Category) => outfit.some((p) => p.category === category)
  if (!hasOutfitBase(outfit))
    return has('Tops')
      ? { label: 'Choose bottoms', category: 'Bottoms' }
      : { label: 'Choose a top', category: 'Tops' }
  if (!has('Shoes')) return { label: 'Choose shoes', category: 'Shoes' }
}
