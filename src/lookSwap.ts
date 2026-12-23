import { byFit, outfitSignature } from './dailyRanking.ts'
import { dateOf, swapLocks } from './planDates.ts'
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
  type Weather,
} from './stylist.ts'
import { tripWeather } from './packing.ts'
import { weatherFor } from './weatherStatus.ts'

// The pieces that suit the rest of the outfit come first.
export function replacements(items: Piece[], look: Look, piece: Piece, weather?: Weather) {
  const pool = stylingItems(items, piece.id).filter(
    (p) => !p.laundry && p.category === piece.category && !look.ids.includes(p.id),
  )
  const rest = partOf(items, look).filter((p) => p.id !== piece.id)
  return byFit(pool, rest, look.occasion, weather)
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
  const weather = picking
    ? (tripWeather(data, picking) ?? weatherFor(dateOf(picking), data.weather))
    : data.weather
  const next = makeLook(pieces, current.occasion, planned && planned !== day ? undefined : weather)
  if (planned || pieces.some((p) => p.laundry)) return { preview: next } as const

  const locks = swapLocks(current, old.id, replacement.id, pin, kept)
  const context = data.occasion === current.occasion ? data : { ...data, occasion: current.occasion }
  const deck = recommend({ ...context, weather }, style, locks.fixed, 0, picking ?? day, locks.kept)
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
