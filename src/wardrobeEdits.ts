import type { Losses } from './itemOutfits.ts'
import { applyImport } from './basicPhotos.ts'
import { upsertEntry, type ShoppingEntry } from './journal.ts'
import {
  isPersonal,
  keyFor,
  makeLook,
  partOf,
  removePieces,
  type Data,
  type Look,
  type Piece,
} from './stylist.ts'

export function setLaundry(data: Data, ids: string[], laundry: boolean): Data {
  const changed = new Set(ids)
  const update = (p: Piece) => (changed.has(p.id) ? { ...p, laundry } : p)
  return {
    ...data,
    items: data.items.map(update),
    shopping: data.shopping?.map((e) =>
      changed.has(e.piece.id) ? { ...e, piece: update(e.piece) } : e,
    ),
  }
}

// Clothes are washed before they are put away, so they come back ready to wear.
export function setStored(data: Data, ids: string[], stored: boolean): Data {
  const changed = new Set(ids)
  const update = (p: Piece) =>
    changed.has(p.id) ? { ...p, stored: stored || undefined, laundry: undefined } : p
  return {
    ...data,
    items: data.items.map(update),
    shopping: data.shopping?.map((e) =>
      changed.has(e.piece.id) ? { ...e, piece: update(e.piece) } : e,
    ),
  }
}

export function toggleSaved(data: Data, look: Look) {
  const saved = data.saved.filter((s) => keyFor(s) !== keyFor(look))
  const added = saved.length === data.saved.length
  return { next: { ...data, saved: added ? [look, ...saved] : saved }, added }
}

// Nothing when the original was only a suggestion.
export function replaceSaved(saved: Look[], original: Look | undefined, next: Look) {
  const key = original && keyFor(original)
  if (!saved.some((s) => keyFor(s) === key)) return
  return saved
    .filter((s) => keyFor(s) === key || keyFor(s) !== keyFor(next))
    .map((s) => (keyFor(s) === key ? next : s))
}

// One outfit can be saved and planned on several days. It has one name everywhere.
// Without a name it goes back to the title its pieces suggest.
export function nameLook(data: Data, look: Look, name: string) {
  const key = keyFor(look)
  const title = name.trim().replace(/\s+/g, ' ')
  function rename(l: Look): Look {
    if (keyFor(l) !== key) return l
    if (title) return { ...l, title, named: true }
    const { named, ...rest } = l
    return { ...rest, title: makeLook(partOf(data.items, l), l.occasion).title }
  }
  const plan = Object.fromEntries(Object.entries(data.plan).map(([day, l]) => [day, rename(l)]))
  return { next: { ...data, saved: data.saved.map(rename), plan }, look: rename(look) }
}

// Giving the same rating twice takes it back.
export function rateLook(data: Data, look: Look, n: number) {
  const key = keyFor(look)
  const ratings = { ...data.ratings }
  if (ratings[key] === n) delete ratings[key]
  else ratings[key] = n
  return { next: { ...data, ratings }, rated: !!ratings[key] }
}

export function noteDay(data: Data, date: string, note: string): Data {
  const { [date]: previous, ...notes } = data.notes ?? {}
  if (note.trim()) notes[date] = note.trim()
  return { ...data, notes: Object.keys(notes).length ? notes : undefined }
}

export function clearPlan(data: Data, date: string): Data {
  const plan = { ...data.plan }
  delete plan[date]
  return { ...data, plan }
}

export function importPieces(data: Data, pieces: Piece[]) {
  const { items, added } = applyImport(data.items, pieces)
  // A basic may also be a purchase. Replacing its illustration must update
  // shopping history with the same photo and preserve the original price.
  const replacements = new Map(pieces.map((p) => [p.id, p]))
  const next: Data = {
    ...data,
    items,
    shopping: data.shopping?.map((e) => {
      const piece = replacements.get(e.piece.id)
      return piece && e.status === 'bought' ? { ...e, piece } : e
    }),
  }
  return { next, added }
}

export function importSummary(added: number, total: number) {
  return added < total
    ? (added ? added + ' added · ' : '') + (total - added) + ' updated'
    : total === 1
      ? 'Added to wardrobe'
      : total + ' pieces added to wardrobe'
}

export function savePiece(data: Data, p: Piece, purchase?: ShoppingEntry) {
  const entries = data.shopping ?? []
  const exists = data.items.some((x) => x.id === p.id)
  const items = exists ? data.items.map((x) => (x.id === p.id ? p : x)) : [p, ...data.items]
  // The shopping check has already revalidated the chosen look against the
  // current closet. Keep its exact IDs, including pieces in the laundry.
  // Saved indicates availability separately from ownership.
  const picked = purchase?.look
  const pieces = picked && partOf(items, picked)
  const boughtLook =
    picked && pieces && pieces.length === picked.ids.length && pieces.every(isPersonal)
      ? { ...makeLook(pieces, picked.occasion), title: p.name }
      : undefined
  const next: Data = {
    ...data,
    items,
    saved: boughtLook
      ? [boughtLook, ...data.saved.filter((s) => keyFor(s) !== keyFor(boughtLook))]
      : data.saved,
    shopping: purchase
      ? upsertEntry(entries, purchase)
      : entries.map((e) => (e.piece.id === p.id ? { ...e, piece: p } : e)),
  }
  return { next, exists, boughtLook }
}

export function forgetPieces(data: Data, ids: string[]): Data {
  const entries = data.shopping ?? []
  return {
    ...removePieces(data, ids),
    shopping: entries.filter((e) => !ids.includes(e.piece.id)),
  }
}

// The clothes leave as with any removal. The record and its photo stay, so the
// owner can see later what didn't work out.
export function returnPiece(data: Data, id: string, date: number): Data {
  const entries = data.shopping ?? []
  const purchase = entries.find((e) => e.piece.id === id && e.status === 'bought')
  if (!purchase) return data
  return {
    ...removePieces(data, [id]),
    shopping: upsertEntry(entries, { ...purchase, status: 'skipped', returned: true, date }),
  }
}

// What goes with a piece. Its photo files are deleted for good, while a piece
// without them can be brought back with Undo.
export function removalNote(items: Piece[], { saved, planned }: Losses, recorded: boolean) {
  const one = items.length === 1
  const also = [
    items.some((p) => p.modelId) && (one ? 'its 3D view' : 'their 3D views'),
    saved && (saved === 1 ? '1 saved outfit' : saved + ' saved outfits'),
    planned && (planned === 1 ? '1 planned day' : planned + ' planned days'),
    recorded && (one ? 'its shopping record' : 'their shopping records'),
  ].filter(Boolean)
  const list = also.length > 1 ? also.slice(0, -1).join(', ') + ' and ' + also.at(-1) : also[0]
  const lasting = items.some((p) => [p.photo, p.modelId].some((id) => id && !id.startsWith('data:')))
  return (
    `${one ? items[0].name : items.length + ' pieces'} will leave your wardrobe` +
    (list ? ', along with ' + list : '') +
    (lasting ? '. This can’t be undone.' : '.')
  )
}

export function droppedEntries(entries: ShoppingEntry[], shopping: ShoppingEntry[]) {
  const current = new Set(shopping.map((entry) => entry.piece.id))
  return entries.filter((e) => !current.has(e.piece.id))
}

// Entries whose piece another tab removed, or gave a different photo or 3D view.
export function staleEntries(entries: ShoppingEntry[], next: Data) {
  const latest = new Map(next.shopping?.map(({ piece }) => [piece.id, piece]))
  return entries.filter(({ piece }) => {
    const updated = latest.get(piece.id)
    return !updated || updated.photo !== piece.photo || updated.modelId !== piece.modelId
  })
}

// A piece from a shopping check keeps its price on the purchase, where the
// month's spending finds it.
export function setPrices(data: Data, prices: ReadonlyMap<string, number>): Data {
  const bought = new Set(data.shopping?.flatMap((e) => (e.status === 'bought' ? [e.piece.id] : [])))
  return {
    ...data,
    items: data.items.map((p) =>
      prices.has(p.id) && !bought.has(p.id) ? { ...p, paidCents: prices.get(p.id) } : p,
    ),
    shopping: data.shopping?.map((e) =>
      e.status === 'bought' && prices.has(e.piece.id) ? { ...e, priceCents: prices.get(e.piece.id) } : e,
    ),
  }
}
