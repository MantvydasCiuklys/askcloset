import { checkId, checkPrice, hasFindChanges, type Check } from './checks.ts'
import { productLink, type ShoppingEntry } from './journal.ts'
import type { Piece } from './stylist'

export type LinkMatch = {
  piece: Piece
  priceCents?: number
  status?: ShoppingEntry['status']
  edited?: boolean
  // Open the original entry only when there isn't a live check to resume.
  saved?: ShoppingEntry
}

export function linkMatches(input: string, recent: Check[], entries: ShoppingEntry[]): LinkMatch[] {
  const url = productLink(input)
  if (!url) return []
  // Both the query and fragment can identify the chosen variant.
  const matches = (link?: string) => link && productLink(link) === url
  const found = new Map<string, LinkMatch>()
  for (const row of [...recent].reverse()) {
    const id = checkId(row)
    const saved = entries.find((e) => e.piece.id === id)
    // A shopper can change or remove the link in their journal. Keep the
    // updated link authoritative while retaining unsaved edits in the check.
    if (saved?.status === 'bought' || !matches(saved ? saved.url : row.url)) continue
    found.set(id, {
      piece: row.check.piece,
      priceCents: checkPrice(row, saved),
      status: saved?.status,
      edited: hasFindChanges(row, saved),
    })
  }
  for (const entry of entries) {
    const { piece, priceCents, status } = entry
    if (!found.has(piece.id) && matches(entry.url))
      found.set(piece.id, { piece, priceCents, status, saved: entry })
  }
  return [...found.values()]
}
