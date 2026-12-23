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

export type Losses = { saved: number; planned: number }

// What the owner loses with these pieces: outfits they saved and days they planned.
export function lossesWith(data: Data, ids: string[], today: string): Losses {
  const uses = (look: Look) => look.ids.some((id) => ids.includes(id))
  return {
    saved: data.saved.filter(uses).length,
    planned: Object.keys(data.plan).filter((day) => day >= today && uses(data.plan[day])).length,
  }
}
