import { outfitSignature } from './dailyRanking.ts'
import { swapLocks } from './planDates.ts'
import {
  isPersonal,
  makeLook,
  partOf,
  recommend,
  stylingItems,
  type Data,
  type Look,
  type Piece,
  type Style,
} from './stylist.ts'

export function replacements(items: Piece[], look: Look, piece: Piece) {
  return stylingItems(items, piece.id).filter(
    (p) => !p.laundry && p.category === piece.category && !look.ids.includes(p.id),
  )
}

// A planned swap is always a preview. A saved outfit may need several swaps
// before it can appear in Today. Neither path edits the original saved outfit.
export function swapPiece(
  data: Data,
  current: Look,
  old: Piece,
  replacement: Piece,
  options: {
    day: string
    planned?: string
    picking?: string
    style: Style
    pin?: string
    kept: string[]
  },
) {
  const { day, planned, picking, style, pin, kept } = options
  const pieces = partOf(data.items, current).map((p) => (p.id === old.id ? replacement : p))
  const next = makeLook(pieces, current.occasion, planned && planned !== day ? undefined : data.weather)
  if (planned || pieces.some((p) => p.laundry)) return { preview: next } as const

  const locks = swapLocks(current, old.id, replacement.id, pin, kept)
  const context = data.occasion === current.occasion ? data : { ...data, occasion: current.occasion }
  const deck = recommend(context, style, locks.fixed, 0, picking ?? day, locks.kept)
  const required = new Set(locks.fixed ? [locks.fixed, ...locks.kept] : locks.kept)
  const first = outfitSignature(pieces, required)
  const others = deck.filter((l) => {
    const parts = partOf(data.items, l)
    return (
      outfitSignature(parts, required) !== first &&
      parts.every((p) => isPersonal(p) === isPersonal(replacement))
    )
  })
  return { context, looks: [next, ...others.slice(0, 4)], ...locks }
}
