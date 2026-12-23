import { weatherFit } from './dailyRanking.ts'
import { withEnglishName } from './foreignWords.ts'
import { isPersonal, keyFor, type Data, type Look, type Piece, type Weather } from './stylist.ts'
import { searchWardrobe } from './wardrobeFilters.ts'

export const collections = [
  'All outfits',
  'Good for today',
  'Ready to wear',
  'In laundry',
  'Sample looks',
] as const
export type Collection = (typeof collections)[number]

function words(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\bt[ -]shirts?\b/g, 'tshirt')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
}

// Without an outer layer, a cool day feels a few degrees colder on what is worn.
function suitsWeather(pieces: Piece[], look: Look, weather: Weather) {
  const covered = weather.temp >= 15 || pieces.some((p) => p.category === 'Outerwear')
  const colder = { ...weather, temp: weather.temp - 5 }
  return pieces.every(
    (p) =>
      weatherFit(withEnglishName(p), weather, look.occasion) >= 0 &&
      (covered || weatherFit(withEnglishName(p), colder, look.occasion) >= 0),
  )
}

// Resolve IDs once, so browsing a large closet only revisits the pieces used by favorites.
export function savedCatalog({ items, saved, weather }: Pick<Data, 'items' | 'saved' | 'weather'>) {
  const byId = new Map(items.map((item) => [item.id, item]))
  const used = new Set<Piece>()
  const outfits = saved.map((look, tint) => {
    const pieces = look.ids.flatMap((id) => byId.get(id) ?? [])
    for (const piece of pieces) used.add(piece)
    const missing = pieces.length === 0 || pieces.length < look.ids.length
    const sample = pieces.some((piece) => !isPersonal(piece))
    const washing = pieces.filter((piece) => piece.laundry)
    const ready = !missing && !sample && !washing.length
    const suits = ready && suitsWeather(pieces, look, weather)
    const terms = words(
      [
        look.title,
        look.occasion,
        ready && 'ready to wear',
        sample && 'sample looks',
        !!washing.length && 'in laundry',
        missing && 'missing pieces',
      ]
        .filter(Boolean)
        .join(' '),
    )
    return { key: keyFor(look), tint, look, pieces, missing, sample, washing, ready, suits, terms }
  })
  return { outfits, items: [...used] }
}

export type SavedOutfit = ReturnType<typeof savedCatalog>['outfits'][number]

export function inCollection(outfit: SavedOutfit, collection: Collection) {
  switch (collection) {
    case 'All outfits':
      return true
    case 'Good for today':
      return outfit.suits
    case 'Ready to wear':
      return outfit.ready
    case 'In laundry':
      return outfit.washing.length > 0
    case 'Sample looks':
      return outfit.sample
  }
}

export function searchSaved({ outfits, items }: ReturnType<typeof savedCatalog>, query: string) {
  // A phrase like “work jeans loafers” can describe the occasion and two
  // separate pieces. Match the same colors and garment synonyms as Wardrobe.
  let results = outfits
  for (const word of new Set(words(query))) {
    if (!results.length) break
    const { visible, closeMatches } = searchWardrobe(items, 'All', word, {})
    const matches = new Set(closeMatches ? [] : visible)
    results = results.filter(
      (outfit) =>
        outfit.terms.some((term) => term.startsWith(word)) ||
        outfit.pieces.some((item) => matches.has(item)),
    )
  }
  return results
}

// Generated names can repeat. Only add an item name if it distinguishes
// the look from every other result with the same title and occasion.
export function distinguishingPieces(results: SavedOutfit[]) {
  const groups = new Map<string, SavedOutfit[]>()
  for (const outfit of results) {
    const label = outfit.look.occasion + ' ' + outfit.look.title.trim().toLowerCase()
    const group = groups.get(label)
    if (group) group.push(outfit)
    else groups.set(label, [outfit])
  }
  const details = new Map<string, string>()
  for (const group of groups.values()) {
    if (group.length < 2) continue
    const counts = new Map<string, number>()
    for (const outfit of group) {
      for (const { name } of outfit.pieces) {
        const key = name.trim().toLowerCase()
        counts.set(key, (counts.get(key) ?? 0) + 1)
      }
    }
    for (const outfit of group) {
      const piece = outfit.pieces.find(
        ({ name }) => name.trim() && counts.get(name.trim().toLowerCase()) === 1,
      )
      if (piece) details.set(outfit.key, piece.name)
    }
  }
  return details
}
