import { basicCatalog, basicKey, basicPiece, ownedBasicKeys, type Basic } from './basics.ts'
import { basicColors } from './basicColors.ts'
import { describedPiece } from './describeFind.ts'
import { keyFor, makeLook, type Data, type Piece } from './stylist.ts'

// Only local catalog references survive decoding. Never carry guest objects,
// free text, media, links, original IDs or account data into the picker.
const catalog = new Map<string, { basic: Basic; color: string }>()
for (const basic of basicCatalog) {
  for (const color of Object.keys(basicColors)) {
    const key = basicKey(basic.template, color)
    if (basic.colors.includes(color)) catalog.set(key, { basic, color })
    catalog.set('wish:' + key, { basic, color })
  }
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function reference(value: unknown, wish = false) {
  if (
    !record(value) ||
    'photo' in value ||
    'modelId' in value ||
    'visual' in value ||
    'appearance' in value ||
    'scanAppearance' in value
  )
    return
  const { template, color } = value
  if (
    typeof template !== 'string' ||
    typeof color !== 'string' ||
    template.length > 32 ||
    color.length > 32
  )
    return
  const key = (wish ? 'wish:' : '') + basicKey(template, color)
  const entry = catalog.get(key)
  if (
    entry?.color === color &&
    entry.basic.template === template &&
    entry.basic.category === value.category
  )
    return key
}

export function findReference(piece: Piece) {
  return reference(piece, true)
}

export function isFindReference(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('wish:') && catalog.has(value)
}

export type GuestCatalog = { pieces: string[]; outfits: string[][]; wishes: string[] }

function validOutfit(parts: string[]) {
  const groups = new Set(parts.map((key) => catalog.get(key)!.basic.category))
  if (groups.size !== parts.length || !groups.has('Shoes')) return false
  return groups.has('Dresses')
    ? !groups.has('Tops') && !groups.has('Bottoms')
    : groups.has('Tops') && groups.has('Bottoms')
}

export function decodeGuestCatalog(text: string | null): GuestCatalog | undefined {
  if (!text || text.length > 2 * 1024 * 1024) return
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return
  }
  if (!record(raw) || !Array.isArray(raw.items)) return
  const pieces = new Set<string>()
  const wishes = new Set<string>()
  const outfits = new Map<string, string[]>()
  const byId = new Map<string, string | undefined>()
  for (const item of raw.items) {
    if (!record(item) || typeof item.id !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(item.id)) continue
    const key = reference(item)
    // Ambiguous and sample IDs can never be used to reconstruct an outfit.
    byId.set(item.id, byId.has(item.id) ? undefined : key)
    if (key) pieces.add(key)
  }
  if (Array.isArray(raw.saved)) {
    for (const saved of raw.saved) {
      if (!record(saved) || !Array.isArray(saved.ids) || saved.ids.length < 2 || saved.ids.length > 6)
        continue
      const keys = saved.ids.map((id: unknown) => (typeof id === 'string' ? byId.get(id) : undefined))
      if (!keys.every((key): key is string => !!key) || !validOutfit(keys)) continue
      outfits.set(keyFor({ ids: keys }), keys)
    }
  }
  if (Array.isArray(raw.shopping)) {
    for (const entry of raw.shopping) {
      if (!record(entry) || entry.status !== 'wish') continue
      const key = reference(entry.piece, true)
      if (key) wishes.add(key)
    }
  }
  if (!pieces.size && !wishes.size) return
  return { pieces: [...pieces], outfits: [...outfits.values()], wishes: [...wishes] }
}

export function guestPreview(key: string, id = key): Piece {
  const { basic, color } = catalog.get(key)!
  return key.startsWith('wish:')
    ? describedPiece(basic, color, id)
    : basicPiece(basic.template, color, id)
}

export function guestOptions(source: GuestCatalog, data: Data) {
  const existing = ownedBasicKeys(data.items)
  const matched = new Map<string, string>()
  for (const piece of data.items) {
    const key = reference(piece)
    if (key && !matched.has(key)) matched.set(key, piece.id)
  }
  const wishes = new Set(
    (data.shopping ?? [])
      .filter((entry) => entry.status === 'wish')
      .map((entry) => reference(entry.piece, true)),
  )
  const saved = new Set(data.saved.map(keyFor))
  const outfits = source.outfits.flatMap((keys) => {
    const needs = keys.filter((key) => !matched.has(key))
    // A name match with an account photo blocks a duplicate basic but
    // must never silently attach that private image to a new saved look.
    if (needs.some((key) => existing.has(key))) return []
    if (!needs.length && saved.has(keyFor({ ids: keys.map((key) => matched.get(key)!) }))) return []
    return [{ key: 'look:' + keyFor({ ids: keys }), keys, needs }]
  })
  return {
    pieces: source.pieces.filter((key) => !existing.has(key)),
    wishes: source.wishes.filter((key) => !wishes.has(key)),
    outfits,
    matched,
  }
}

export type GuestOptions = ReturnType<typeof guestOptions>

export function selectedGuestOptions(options: GuestOptions, selected: ReadonlySet<string>) {
  const chosen = (key: string) => selected.has(key)
  const pieces = options.pieces.filter(chosen)
  const wishes = options.wishes.filter(chosen)
  const outfits = options.outfits.filter((look) => chosen(look.key) && look.needs.every(chosen))
  const count = (n: number, one: string, many: string) => (n ? n + ' ' + (n === 1 ? one : many) : '')
  const summary = [
    count(pieces.length, 'piece', 'pieces'),
    count(outfits.length, 'outfit', 'outfits'),
    count(wishes.length, 'wish', 'wishes'),
  ]
    .filter(Boolean)
    .join(' · ')
  return { pieces, wishes, outfits, summary }
}

// Recheck duplicates against the current member wardrobe when committing.
// Only the app's normal member save path can persist the returned state.
export function addGuestSelections(
  data: Data,
  source: GuestCatalog,
  selected: ReadonlySet<string>,
  newId: () => string,
) {
  const options = guestOptions(source, data)
  const { pieces, outfits, wishes, summary } = selectedGuestOptions(options, selected)
  if (!summary) return
  const items = pieces.map((key) => {
    const piece = guestPreview(key, newId())
    options.matched.set(key, piece.id)
    return piece
  })
  const saved = outfits.map(({ keys }) =>
    makeLook(
      keys.map((key) => guestPreview(key, options.matched.get(key)!)),
      'Everyday',
    ),
  )
  const date = Date.now()
  const shopping = wishes.map((key) => ({
    piece: guestPreview(key, newId()),
    status: 'wish' as const,
    date,
  }))
  const total = items.length + saved.length + shopping.length
  return {
    summary: 'Added ' + (total > 1 ? total + ' guest picks' : summary),
    next: {
      ...data,
      ...(items.length && { items: [...items, ...data.items] }),
      ...(saved.length && { saved: [...saved, ...data.saved] }),
      ...(shopping.length && { shopping: [...shopping, ...(data.shopping ?? [])] }),
    },
  }
}
