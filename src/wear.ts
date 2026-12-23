import { completeOutfit } from './outfitBase.ts'
import { keyFor, makeLook, partOf, type Data, type Look, type Piece, type Wear } from './stylist.ts'

export function wearKey(w: Wear) {
  return w.date + ':' + JSON.stringify([...new Set(w.ids)].sort())
}

export function wearOf(look: Look, date: string): Wear {
  return { date, ids: [...new Set(look.ids)], occasion: look.occasion }
}

// A wear only stores its pieces. The name comes from that day's plan or from
// the saved outfit, so an outfit reads the same wherever it appears.
export function wornLook(data: Data, entry: Wear): Look {
  const key = keyFor(entry)
  const same = [data.plan[entry.date], ...data.saved].filter((l) => l && keyFor(l) === key)
  const exact = same.find((l) => l.occasion === entry.occasion)
  if (exact) return exact
  const look = makeLook(partOf(data.items, entry), entry.occasion)
  const named = same.find((l) => l.named)
  return named ? { ...look, title: named.title, named: true } : look
}

// Two looks can become the same wear when a garment is removed. Keep the
// newest entry for that day and combination. Never store a snapshot of a
// removed garment, or drop the wear credit for its remaining companions.
export function compactWears(history: Data['worn'], keep: (id: string) => boolean): Wear[] {
  const seen = new Set<string>()
  const result: Wear[] = []
  for (const { date, ids, occasion } of history ?? []) {
    const row = { date, ids: [...new Set(ids.filter(keep))], occasion }
    if (!row.ids.length) continue
    const key = wearKey(row)
    if (seen.has(key)) continue
    seen.add(key)
    result.push(row)
  }
  return result
}

// A single item can still have a wear history. Only a wearable combination
// should open the full outfit editor where it can be saved or planned.
export function wearStatus(items: readonly Piece[]) {
  if (items.some((item) => item.laundry)) return 'laundry'
  return completeOutfit(items) ? 'ready' : 'partial'
}

// Wear dates are local calendar days. Never subtract 24 hours from the
// current clock to identify yesterday around a daylight-saving transition.
export function wearDate(date: string, today: string) {
  const relative =
    date === today
      ? 'Today'
      : Date.parse(today) - Date.parse(date) === 86400000
        ? 'Yesterday'
        : undefined
  const calendar = new Date(date + 'T12:00:00').toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    ...(date.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {}),
  })
  return { relative, calendar }
}

export function wasWorn(data: Data, entry: Wear) {
  const sameDay = data.worn?.filter((row) => row.date === entry.date)
  if (!sameDay?.length) return false
  const match = wearKey(entry)
  if (sameDay.some((row) => wearKey(row) === match)) return true
  // Older entries can still reference a missing item. Match the same
  // surviving combination that the history page and removal action show.
  if (!sameDay.some((row) => row.ids.length > entry.ids.length)) return false
  const owned = new Set(data.items.map((item) => item.id))
  return compactWears(sameDay, (id) => owned.has(id)).some((row) => wearKey(row) === match)
}

export function updateWears(data: Data, entry: Wear, remove: boolean): Data {
  const owned = new Set(data.items.map((item) => item.id))
  const history = data.worn ?? []
  const worn = compactWears(remove ? history : [entry, ...history], (id) => owned.has(id))
  if (!remove) return { ...data, worn }
  const match = wearKey(entry)
  return {
    ...data,
    worn: worn.filter((row) => row.date !== entry.date || wearKey(row) !== match),
  }
}

// How often this exact outfit has been worn, and when last.
export function outfitWears(data: Data, look: Pick<Look, 'ids'>, today: string) {
  const key = keyFor(look)
  const days = new Set(
    data.worn?.filter((entry) => entry.date <= today && keyFor(entry) === key).map((e) => e.date),
  )
  return { days: days.size, latest: [...days].sort().at(-1) }
}

// How much a piece is really worn, for deciding whether to buy another like it.
export function pieceWorn(data: Data, id: string, today: string) {
  const stats = wearStats(data.worn, today).get(id)
  if (!stats) return
  const { relative, calendar } = wearDate(stats.latest, today)
  const last = relative?.toLowerCase() ?? calendar
  return stats.days === 1 ? 'Worn once, ' + last : `Worn ${stats.days} days, last ${last}`
}

// Short enough to sit beside the occasion of a saved outfit.
export function lastWorn(data: Data, look: Pick<Look, 'ids'>, today: string) {
  const { latest } = outfitWears(data, look, today)
  if (!latest) return
  const { relative, calendar } = wearDate(latest, today)
  return 'Worn ' + (relative?.toLowerCase() ?? calendar)
}

// Shoes shared by two outfits on the same day count as one day of wear.
// Use UTC calendar dates for gaps so daylight-saving changes don't affect them.
export type WearStats = { days: number; latest: string; gap: number }
export function wearStats(history: Data['worn'], day?: string) {
  const byId = new Map<string, WearStats>()
  const seen = new Map<string, Set<string>>()
  const reference = day ? Date.parse(day) : 0
  for (const { ids, date } of history ?? []) {
    if (day && date > day) continue
    let already = seen.get(date)
    if (!already) seen.set(date, (already = new Set()))
    for (const id of ids) {
      if (already.has(id)) continue
      already.add(id)
      const prev = byId.get(id)
      const latest = prev && prev.latest > date ? prev.latest : date
      byId.set(id, {
        days: (prev?.days ?? 0) + 1,
        latest,
        gap: day ? Math.round((reference - Date.parse(latest)) / 86400000) : 0,
      })
    }
  }
  return byId
}

export const firstWear = (history: Data['worn']) =>
  history?.reduce<string | undefined>(
    (first, { date }) => (first && first < date ? first : date),
    undefined,
  )

export function rotationBias(item: Piece, stats?: WearStats) {
  if (!stats) return 0
  const frequent = Math.min(0.72, 0.18 * Math.max(0, stats.days - 1))
  const repeat = stats.gap <= 1 ? 1 : stats.gap === 2 ? 0.4 : 0
  const weight =
    item.category === 'Tops' || item.category === 'Dresses'
      ? 3.2
      : item.category === 'Bottoms'
        ? 1.6
        : item.category === 'Outerwear'
          ? 0.5
          : 0.16
  return frequent - weight * repeat
}

export function paidFor(data: Data, id: string) {
  const purchase = data.shopping?.find((e) => e.status === 'bought' && e.piece.id === id)
  const amount = purchase ? purchase.priceCents : data.items.find((p) => p.id === id)?.paidCents
  return amount !== undefined && Number.isSafeInteger(amount) && amount >= 0 ? amount : undefined
}

export function costPerWear(data: Data, id: string, days: number) {
  const amount = paidFor(data, id)
  return amount !== undefined && days > 0 ? Math.round(amount / days) : undefined
}

// What still has to be washed before an outfit can be worn.
export function laundryNote(pieces: readonly Piece[]) {
  const dirty = pieces.filter((p) => p.laundry)
  if (!dirty.length) return
  return (dirty.length > 1 ? dirty.length + ' pieces' : dirty[0].name) + ' in laundry'
}
