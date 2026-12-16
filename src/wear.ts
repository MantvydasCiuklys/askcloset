import type { Data, Look, Piece, Wear } from './stylist.ts'

export function wearKey(w: Wear) {
  return w.date + ':' + [...w.ids].sort().join('|')
}

export function wearOf(look: Look, date: string): Wear {
  return { date, ids: [...look.ids], occasion: look.occasion }
}

export function wasWorn(data: Data, entry: Wear) {
  const match = wearKey(entry)
  return data.worn?.some((w) => w.date === entry.date && wearKey(w) === match) ?? false
}

export function updateWears(data: Data, entry: Wear, remove: boolean): Data {
  const match = wearKey(entry)
  const worn = (data.worn ?? []).filter((row) => row.date !== entry.date || wearKey(row) !== match)
  if (!remove) worn.unshift(entry)
  return { ...data, worn }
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

export function costPerWear(data: Data, id: string, days: number) {
  const amount = data.shopping?.find((e) => e.status === 'bought' && e.piece.id === id)?.priceCents
  return amount !== undefined && days > 0 ? Math.round(amount / days) : undefined
}
