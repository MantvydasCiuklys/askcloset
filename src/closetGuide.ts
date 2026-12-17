import type { Category, Piece } from './stylist.ts'

// A dress replaces the separates. Count unavailable pieces as owned so
// shopping never nudges someone to add a duplicate while laundry is out.
export function closetGuide(own: Piece[]) {
  if (!own.length) return { hint: 'Pick a few things you wear often. No photos needed.', building: true }
  const has = (role: Category) => own.some((p) => p.category === role)
  const missing: string[] = []
  if (!has('Dresses')) {
    if (!has('Tops')) missing.push('a top')
    if (!has('Bottoms')) missing.push('bottoms')
  }
  if (!has('Shoes')) missing.push('shoes')
  const count = own.length + (own.length === 1 ? ' piece' : ' pieces')
  if (!missing.length) return { hint: count + ' to check against when you shop.', building: false }
  const add = missing.length === 3 ? 'a top, bottoms and shoes' : missing.join(' and ')
  return { hint: 'Add ' + add + ' for a complete look.', building: true }
}
