import { alike } from './purchase.ts'
import { categories, type Category, type Data, type Piece } from './stylist.ts'
import { coversResting, isResting, restingDays, wardrobeColors, sameColor } from './wardrobeFilters.ts'
import { costPerWear, firstWear, paidFor, wearStats } from './wear.ts'

// Pieces that do the same job, the most worn first. Seeing them side by side
// shows which one gets worn, and whether another is needed.
function lookalikes(items: Piece[], worn: (p: Piece) => number) {
  const groups: Piece[][] = []
  for (const item of items) {
    const group = groups.find(([first]) => alike(first, item))
    if (group) group.push(item)
    else groups.push([item])
  }
  return groups
    .filter((group) => group.length > 1)
    .sort((a, b) => b.length - a.length)
    .slice(0, 3)
    .map((group) => group.map((item) => ({ item, days: worn(item) })).sort((a, b) => b.days - a.days))
}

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
  // Clothes in storage aren't counted, and neither is a wear log that is still new.
  const resting = coversResting(wears, firstWear(data.worn), today)
    ? items.filter((p) => isResting(p, wears)).length
    : 0
  return {
    alike: lookalikes(items, (p) => wears.get(p.id)?.days ?? 0),
    resting,
    kinds: kinds.sort((a, b) => b.count - a.count),
    colors,
    paid: { cents: paid.reduce((sum, cents) => sum + cents, 0), count: paid.length },
    logged: wears.size > 0,
    recent: items.filter((p) => (wears.get(p.id)?.gap ?? Infinity) < restingDays).length,
    best,
  }
}
