import { basicCatalog, basicKey, basicPiece, ownedBasicKeys, pieceKey, type Basic } from './basics.ts'
import { basicColors } from './basicColors.ts'
import { describedPiece } from './describeFind.ts'
import { kinds } from './kinds.ts'
import { validDay } from './packing.ts'
import {
  keyFor,
  localDate,
  makeLook,
  occasions,
  type Data,
  type Occasion,
  type Piece,
} from './stylist.ts'
import { wearKey } from './wear.ts'

// Only local catalog references survive decoding. Never carry guest objects,
// free text, media, links, original IDs or account data into the picker.
const catalog = new Map<string, { basic: Basic; color: string; kind?: string }>()
for (const basic of basicCatalog) {
  for (const color of Object.keys(basicColors)) {
    const key = basicKey(basic.template, color)
    catalog.set(key, { basic, color })
    catalog.set('wish:' + key, { basic, color })
    for (const [template, kind] of kinds) {
      if (template !== basic.template) continue
      catalog.set(key + '|' + kind, { basic, color, kind })
      catalog.set('wish:' + key + '|' + kind, { basic, color, kind })
    }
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
  const { template, color, name } = value
  if (
    typeof template !== 'string' ||
    typeof color !== 'string' ||
    template.length > 32 ||
    color.length > 32
  )
    return
  const key =
    (wish ? 'wish:' : '') +
    pieceKey({ template, color, name: typeof name === 'string' ? name.slice(0, 200) : '' })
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

// An outfit on a date. Notes, titles and prices stay behind.
export type GuestDay = { date: string; keys: string[]; occasion: Occasion }
export const dayKinds = ['plan', 'worn'] as const
export type DayKind = (typeof dayKinds)[number]
export type GuestCatalog = {
  pieces: string[]
  outfits: string[][]
  wishes: string[]
  plan: GuestDay[]
  worn: GuestDay[]
}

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
  function days(entries: [unknown, unknown][]) {
    const found = new Map<string, GuestDay>()
    for (const [date, entry] of entries.slice(0, 4000)) {
      if (typeof date !== 'string' || !validDay(date) || !record(entry)) continue
      const { ids, occasion = 'Everyday' } = entry
      if (!Array.isArray(ids) || !ids.length || ids.length > 8) continue
      const keys = ids.map((id: unknown) => (typeof id === 'string' ? byId.get(id) : undefined))
      if (!keys.every((key): key is string => !!key) || new Set(keys).size !== keys.length) continue
      const known = occasions.find((name) => name === occasion)
      if (known)
        found.set(wearKey({ date, ids: keys, occasion: known }), { date, keys, occasion: known })
    }
    return [...found.values()]
  }
  return {
    pieces: [...pieces],
    outfits: [...outfits.values()],
    wishes: [...wishes],
    plan: days(record(raw.plan) ? Object.entries(raw.plan) : []).filter((day) => validOutfit(day.keys)),
    worn: days(Array.isArray(raw.worn) ? raw.worn.map((wear) => [record(wear) && wear.date, wear]) : []),
  }
}

export function guestPreview(key: string, id = key): Piece {
  const { basic, color, kind } = catalog.get(key)!
  return kind || !basic.colors.includes(color) || key.startsWith('wish:')
    ? describedPiece(basic, color, id, undefined, kind)
    : basicPiece(basic.template, color, id)
}

export function guestOptions(source: GuestCatalog, data: Data, today = localDate()) {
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
  // Like an outfit, a day needs pieces that are owned or can still be added.
  function possible({ keys }: GuestDay) {
    return keys.every((key) => matched.has(key) || !existing.has(key))
  }
  const logged = new Set(data.worn?.map(wearKey))
  return {
    // Never replace a plan the account already has, or bring one that has passed.
    plan: source.plan.filter((day) => possible(day) && day.date >= today && !data.plan[day.date]),
    worn: source.worn.filter((day) => {
      const ids = day.keys.map((key) => matched.get(key) ?? key)
      return possible(day) && day.date <= today && !logged.has(wearKey({ ...day, ids }))
    }),
    pieces: source.pieces.filter((key) => !existing.has(key)),
    wishes: source.wishes.filter((key) => !wishes.has(key)),
    outfits,
    matched,
  }
}

export type GuestOptions = ReturnType<typeof guestOptions>

// The days whose pieces all come along with the current selection.
export function coveredDays(options: GuestOptions, selected: ReadonlySet<string>, kind: DayKind) {
  return options[kind].filter(({ keys }) =>
    keys.every((key) => options.matched.has(key) || selected.has(key)),
  )
}
export const dayChoice = (kind: DayKind) => 'days:' + kind

export function selectedGuestOptions(options: GuestOptions, selected: ReadonlySet<string>) {
  const chosen = (key: string) => selected.has(key)
  const pieces = options.pieces.filter(chosen)
  const wishes = options.wishes.filter(chosen)
  const outfits = options.outfits.filter((look) => chosen(look.key) && look.needs.every(chosen))
  const days = (kind: DayKind) => (chosen(dayChoice(kind)) ? coveredDays(options, selected, kind) : [])
  const plan = days('plan')
  const worn = days('worn')
  const count = (n: number, one: string, many: string) => (n ? n + ' ' + (n === 1 ? one : many) : '')
  const summary = [
    count(pieces.length, 'piece', 'pieces'),
    count(outfits.length, 'outfit', 'outfits'),
    count(wishes.length, 'wish', 'wishes'),
    count(plan.length, 'plan', 'plans'),
    count(worn.length, 'wear', 'wears'),
  ]
    .filter(Boolean)
    .join(' · ')
  return { pieces, wishes, outfits, plan, worn, summary }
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
  const { pieces, outfits, wishes, plan, worn, summary } = selectedGuestOptions(options, selected)
  if (!summary) return
  const items = pieces.map((key) => {
    const piece = guestPreview(key, newId())
    options.matched.set(key, piece.id)
    return piece
  })
  const lookOf = (keys: string[], occasion: Occasion) =>
    makeLook(
      keys.map((key) => guestPreview(key, options.matched.get(key)!)),
      occasion,
    )
  const saved = outfits.map(({ keys }) => lookOf(keys, 'Everyday'))
  const date = Date.now()
  const shopping = wishes.map((key) => ({
    piece: guestPreview(key, newId()),
    status: 'wish' as const,
    date,
  }))
  const wears = worn.map(({ date, keys, occasion }) => ({
    date,
    occasion,
    ids: keys.map((key) => options.matched.get(key)!),
  }))
  const total = items.length + saved.length + shopping.length + plan.length + wears.length
  return {
    summary: 'Added ' + (total > 1 ? total + ' guest picks' : summary),
    next: {
      ...data,
      ...(items.length && { items: [...items, ...data.items] }),
      ...(saved.length && { saved: [...saved, ...data.saved] }),
      ...(plan.length && {
        plan: {
          ...data.plan,
          ...Object.fromEntries(plan.map((day) => [day.date, lookOf(day.keys, day.occasion)])),
        },
      }),
      ...(wears.length && { worn: [...(data.worn ?? []), ...wears] }),
      ...(shopping.length && { shopping: [...shopping, ...(data.shopping ?? [])] }),
    },
  }
}
