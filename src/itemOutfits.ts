import { keyFor, type Data, type Look } from './stylist.ts'

export type ItemOutfit = { look: Look; day?: string }

// The looks an owner has already chosen for one piece: upcoming plans by date,
// then favorites. A saved look that is also planned appears once, with its day.
export function itemOutfits(data: Data, id: string, today: string): ItemOutfit[] {
  const owned = new Set(data.items.map((item) => item.id))
  const usable = (look: Look) => look.ids.includes(id) && look.ids.every((key) => owned.has(key))
  const rows: ItemOutfit[] = [
    ...Object.keys(data.plan)
      .filter((day) => day >= today)
      .sort()
      .map((day) => ({ look: data.plan[day], day })),
    ...data.saved.map((look) => ({ look })),
  ]
  const seen = new Set<string>()
  return rows.filter(({ look }) => {
    const key = keyFor(look)
    if (!usable(look) || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

// How many of those looks would go if these pieces left the wardrobe.
export const looksUsing = (data: Data, ids: string[], today: string) =>
  new Set(ids.flatMap((id) => itemOutfits(data, id, today).map(({ look }) => keyFor(look)))).size
