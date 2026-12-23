import { categories, type Category, type Data, type Piece } from './stylist.ts'
import { restingDays, wardrobeColors, sameColor } from './wardrobeFilters.ts'
import { costPerWear, paidFor, wearStats } from './wear.ts'

// What a wardrobe adds up to. Everything here is counted from what the owner
// entered, so a missing price or an unlogged wear is left out, never guessed.
export function wardrobeOverview(data: Data, items: Piece[], today: string) {
  const wears = wearStats(data.worn, today)
  const kinds = categories.flatMap((name): { name: Category; count: number }[] => {
    const count = items.filter((p) => p.category === name).length
    return count ? [{ name, count }] : []
  })
  const colors = wardrobeColors(items)
    .map((name) => ({ name, count: items.filter((p) => sameColor(p.color, name)).length }))
    .sort((a, b) => b.count - a.count)
  const paid = items.flatMap((p) => paidFor(data, p.id) ?? [])
  const best = items
    .flatMap((item) => {
      const days = wears.get(item.id)?.days ?? 0
      const cents = costPerWear(data, item.id, days)
      // One wear costs the whole price, which says nothing about value yet.
      return cents !== undefined && cents > 0 && days > 1 ? [{ item, days, cents }] : []
    })
    .sort((a, b) => a.cents - b.cents)
    .slice(0, 3)
  return {
    kinds: kinds.sort((a, b) => b.count - a.count),
    colors,
    paid: { cents: paid.reduce((sum, cents) => sum + cents, 0), count: paid.length },
    logged: wears.size > 0,
    recent: items.filter((p) => (wears.get(p.id)?.gap ?? Infinity) < restingDays).length,
    best,
  }
}
