import type { Category, Piece, Style } from './stylist.ts'

export type WardrobeFilters = {
  color?: string
  style?: Style
  availability?: 'Ready to wear' | 'In laundry'
  sort?: 'Name A–Z'
}

function normalize(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[-‐‑–]/g, ' ')
}

// Keep the display spelling of the first matching color, even for custom labels.
export function wardrobeColors(items: Piece[]) {
  const colors = new Map<string, string>()
  for (const { color } of items) {
    const key = normalize(color)
    if (key && !colors.has(key)) colors.set(key, color.trim())
  }
  return [...colors.values()].sort((a, b) => a.localeCompare(b))
}

export function browseWardrobe(
  items: Piece[],
  category: Category | 'All',
  search: string,
  filters: WardrobeFilters,
) {
  const terms = normalize(search).split(/\s+/).filter(Boolean)
  const color = filters.color && normalize(filters.color)
  const visible = items.filter((p) => {
    if (category !== 'All' && category !== p.category) return false
    if (filters.availability && !!p.laundry !== (filters.availability === 'In laundry')) return false
    if (filters.style && p.style !== filters.style) return false
    if (color && normalize(p.color) !== color) return false
    if (!terms.length) return true
    const details = normalize([p.name, p.color, p.material, p.style, p.category].join(' '))
    return terms.every((term) => details.includes(term))
  })
  // The wardrobe is already newest first. Sort only the copy, preserving import order.
  if (filters.sort) visible.sort((a, b) => a.name.localeCompare(b.name))
  return visible
}
