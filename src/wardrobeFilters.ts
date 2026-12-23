import { searchInEnglish } from './foreignWords.ts'
import type { Category, Piece, Style } from './stylist.ts'
import type { WearStats } from './wear.ts'

export type Availability = 'Ready to wear' | 'In laundry' | 'Put away'
export type WardrobeFilters = {
  color?: string
  style?: Style
  availability?: Availability
  worn?: typeof restingLabel
  sort?: 'Name A–Z' | 'Most worn' | 'Least worn'
}

export const restingDays = 30
export const restingLabel = 'Not worn in 30 days'
export type WearLog = ReadonlyMap<string, WearStats>
const noWears: WearLog = new Map()

export const isResting = (item: Piece, wears: WearLog) =>
  !item.stored && (wears.get(item.id)?.gap ?? Infinity) >= restingDays

const available = (p: Piece): Availability =>
  p.laundry ? 'In laundry' : p.stored ? 'Put away' : 'Ready to wear'

// A log that started last week says nothing about a month without wear.
export const coversResting = (wears: WearLog, first?: string, today?: string) =>
  wears.size > 0 && !!first && !!today && Date.parse(today) - Date.parse(first) >= restingDays * 86400000

function normalize(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[-‐‑–]/g, ' ')
    .replace(/\bgrey\b/g, 'gray')
}

export const sameColor = (a: string, b: string) => normalize(a) === normalize(b)

// Keep the display spelling of the first matching color, even for custom labels.
export function wardrobeColors(items: Piece[]) {
  const colors = new Map<string, string>()
  for (const { color } of items) {
    const key = normalize(color)
    if (key && !colors.has(key)) colors.set(key, color.trim())
  }
  return [...colors.values()].sort((a, b) => a.localeCompare(b))
}

const equivalents = new Map<string, string[]>()
for (const words of [
  ['tee', 'tshirt'],
  ['gray', 'grey'],
  ['sweater', 'jumper', 'pullover'],
  ['hoodie', 'hoody'],
  ['sneaker', 'trainer'],
  ['trouser', 'pant', 'slack'],
  ['cami', 'camisole'],
  ['backpack', 'rucksack'],
  ['handbag', 'purse'],
  ['sunglass', 'shade', 'sunny'],
  ['shoe', 'footwear'],
  ['earring', 'hoop'],
  ['jewelry', 'jewellery'],
]) {
  for (const word of words) equivalents.set(word, words)
}

function words(value: string) {
  return normalize(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\bt(?:ee)?\s+shirt/g, 'tshirt')
    .replace(/\b(crew|turtle|mock)\s+neck/g, '$1neck')
    .replace(/\b(trench|rain)coat/g, '$1 coat')
    .split(/[\s.,/()&+:;'"_]+/)
    .filter(Boolean)
    .map((word) => {
      if (word.endsWith('sses')) return word.slice(0, -2)
      if (word.endsWith('ies')) return word.slice(0, -3) + 'y'
      return word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word
    })
}

// Index only descriptive fields. The cache doesn't keep deleted clothes or their images alive.
const index = new WeakMap<Piece, { key: string; terms: string[] }>()
function searchTerms(p: Piece) {
  const key = [p.name, p.color, p.material, p.style, p.category, p.note ?? ''].join(' ')
  const cached = index.get(p)
  if (cached?.key === key) return cached.terms
  const tokens = new Set(words(key))
  if (tokens.has('trench') || tokens.has('parka')) tokens.add('coat')
  if (tokens.has('bomber') || tokens.has('blazer')) tokens.add('jacket')
  if (tokens.has('cardigan') || tokens.has('sweater') || tokens.has('jumper')) tokens.add('knitwear')
  if (tokens.has('hoop') || tokens.has('earring') || tokens.has('necklace')) tokens.add('jewelry')
  if (tokens.has('tshirt') || tokens.has('tee')) tokens.add('shirt')
  if (tokens.has('slingback')) tokens.add('heel')
  if (p.category === 'Bags' && (tokens.has('shoulder') || tokens.has('crescent'))) tokens.add('handbag')
  const terms = [...tokens].flatMap((token) => equivalents.get(token) ?? [token])
  index.set(p, { key, terms })
  return terms
}

// Permit one transposed, missing or mistyped letter, only if there are no direct results.
function near(term: string, word: string) {
  // Four letters say less, so the first one and the length have to be right.
  if (term.length === 4 && (term[0] !== word[0] || word.length !== 4)) return false
  if (term.length < 4 || term.length > 32 || Math.abs(term.length - word.length) > 1) return false
  let i = 0
  while (term[i] === word[i] && i < term.length) i++
  if (term.length !== word.length) {
    return term.length > word.length
      ? term.slice(i + 1) === word.slice(i)
      : word.slice(i + 1) === term.slice(i)
  }
  if (term.slice(i + 1) === word.slice(i + 1)) return true
  return term[i] === word[i + 1] && term[i + 1] === word[i] && term.slice(i + 2) === word.slice(i + 2)
}

export function searchWardrobe(
  items: Piece[],
  category: Category | 'All',
  search: string,
  filters: WardrobeFilters,
  wears = noWears,
): { visible: Piece[]; closeMatches: boolean } {
  const terms = words(
    search.replace(/\bin (?:the )?laundry\b/gi, 'laundry').replace(/\bready to wear\b/gi, 'clean'),
  )
  const color = filters.color && normalize(filters.color)
  const pool = items.filter((p) => {
    if (category !== 'All' && category !== p.category) return false
    if (filters.availability && available(p) !== filters.availability) return false
    if (filters.style && p.style !== filters.style) return false
    if (filters.worn && !isResting(p, wears)) return false
    return !color || normalize(p.color) === color
  })
  function matches(p: Piece, fuzzy: boolean) {
    const tokens = searchTerms(p)
    let corrected = false
    for (const term of terms) {
      // Only a complete availability keyword should match the entire clean closet.
      if ((term === 'laundry' && p.laundry) || (term === 'clean' && !p.laundry && !p.stored)) continue
      // Match prefixes, not arbitrary substrings. “red” should never find “tailored”.
      if (tokens.some((word) => word.startsWith(term))) continue
      if (!fuzzy || corrected || !tokens.some((word) => near(term, word))) return false
      corrected = true
    }
    return true
  }
  let visible = terms.length ? pool.filter((p) => matches(p, false)) : pool
  if (!visible.length && terms.length) {
    // The app names pieces in English, but people search in their own language too.
    const english = searchInEnglish(search)
    if (english && english !== search) {
      const found = searchWardrobe(items, category, english, filters, wears)
      if (found.visible.length) return found
    }
  }
  const fallback = !visible.length && terms.some((term) => term.length >= 4)
  if (fallback) visible = pool.filter((p) => matches(p, true))
  // The wardrobe is already newest first. Sort only the copy, preserving import order.
  const { sort } = filters
  if (sort === 'Name A–Z') visible.sort((a, b) => a.name.localeCompare(b.name))
  else if (sort) {
    const days = (p: Piece) => (wears.get(p.id)?.days ?? 0) * (sort === 'Most worn' ? -1 : 1)
    visible.sort((a, b) => days(a) - days(b))
  } else if (visible.some((p) => p.stored))
    visible = [...visible.filter((p) => !p.stored), ...visible.filter((p) => p.stored)]
  return { visible, closeMatches: fallback && !!visible.length }
}

export function browseWardrobe(
  items: Piece[],
  category: Category | 'All',
  search: string,
  filters: WardrobeFilters,
  wears?: WearLog,
) {
  return searchWardrobe(items, category, search, filters, wears).visible
}

// Dismissing an import should reveal the new pieces. Keep every search
// condition they match, including the owner's sort order. Changing a filter
// manually (with no wardrobe change) can still intentionally show zero items.
export function afterWardrobeChange(
  before: Piece[],
  items: Piece[],
  category: Category | 'All',
  query: string,
  filters: WardrobeFilters,
  visible: Piece[],
) {
  if (items.length > before.length) {
    const known = new Set(before.map((p) => p.id))
    const added = items.filter((p) => !known.has(p.id))
    const showing = new Set(visible.map((p) => p.id))
    if (added.every((p) => showing.has(p.id))) return
    const next = { ...filters }
    if (next.color && added.some((p) => normalize(p.color) !== normalize(next.color!))) delete next.color
    if (next.style && added.some((p) => p.style !== next.style)) delete next.style
    if (next.availability && added.some((p) => available(p) !== next.availability))
      delete next.availability
    const type = added.every((p) => p.category === category) ? category : 'All'
    const match = searchWardrobe(added, type, query, next)
    return {
      category: type,
      query: match.visible.length === added.length && !match.closeMatches ? query : '',
      filters: next,
    }
  }
  if (visible.length || !filters.availability) return
  const previous = browseWardrobe(before, category, query, filters)
  if (!previous.length) return
  const wasVisible = new Set(previous.map((p) => p.id))
  const { availability, ...rest } = filters
  // Only release availability when a matching piece moved from dirty to
  // clean (or vice versa). An unrelated rename should keep the search intact.
  if (items.some((p) => wasVisible.has(p.id) && available(p) !== availability))
    return { category, query, filters: rest }
}
