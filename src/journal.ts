import { shiftDay } from './calendarDays.ts'
import { isPersonal, localDate, type Data, type Occasion, type Piece } from './stylist.ts'
import { checkPurchase, examples, garment, type Decision, type Focus } from './purchase.ts'

export type ShoppingEntry = {
  piece: Piece
  status: 'wish' | 'skipped' | 'bought'
  priceCents?: number
  url?: string
  date: number
  verdict?: string
  helpful?: boolean
  // Bought and taken back to the store. Its status is 'skipped' from then on.
  returned?: boolean
  focus?: Focus
  look?: { occasion: Occasion; ids: string[] }
}

export const euro = (cents: number) => '€' + (cents / 100).toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ',')

export function productLink(text: string): string | undefined {
  const value = text.trim()
  if (value.length > 4096 || !/^https?:\/\/[^/?#]/i.test(value) || /[\s\\]/.test(value)) return
  try {
    const url = new URL(value)
    if (url.hostname && !url.username && !url.password) return url.href
  } catch {
    return
  }
}

// Parse the digits directly to avoid rounding euro amounts through floating point.
export function euroCents(text: string): number | undefined {
  const match = /^(\d+)(?:[,.](\d{1,2}))?$/.exec(text.trim())
  if (!match) return
  const cents = Number(match[1] + (match[2] ?? '').padEnd(2, '0'))
  return Number.isSafeInteger(cents) ? cents : undefined
}

export function upsertEntry(entries: ShoppingEntry[], entry: ShoppingEntry) {
  // Wanting it again starts a new decision.
  if (entry.returned && entry.status !== 'skipped') entry = { ...entry, returned: undefined }
  return [entry, ...entries.filter((e) => e.piece.id !== entry.piece.id)].sort((a, b) => b.date - a.date)
}

export function savings(entries: ShoppingEntry[]) {
  // Entries are newest first. Reconsidering a skip replaces its contribution.
  const counted = new Set<string>()
  let cents = 0,
    count = 0
  for (const { piece, priceCents, status, returned } of entries) {
    if (counted.has(piece.id)) continue
    counted.add(piece.id)
    if (status === 'skipped' && !returned && priceCents !== undefined) {
      cents += priceCents
      count++
    }
  }
  return { cents, count }
}

// What the purchases dated in one month cost, as far as their prices are known.
export function spending(entries: ShoppingEntry[], now: Date) {
  const month = localDate(now).slice(0, 7)
  return entries.reduce(
    (sum, { status, date, priceCents }) =>
      status === 'bought' && localDate(new Date(date)).startsWith(month) ? sum + (priceCents ?? 0) : sum,
    0,
  )
}

// Few stores take anything back after three months.
export const returnable = ({ status, date, piece }: ShoppingEntry, now: number) =>
  status === 'bought' && isPersonal(piece) && now - date < 100 * 86400000

// A recent purchase that has stayed in the closet while others were worn. Most stores
// stop taking returns after two to four weeks. Someone who doesn't log what they wear
// would see everything here, so they see nothing.
export function untried(data: Data, now: Date) {
  const today = localDate(now)
  const month = shiftDay(today, -30)
  const worn = (data.worn ?? []).filter((w) => w.date <= today)
  if (!worn.some((w) => w.date >= month)) return
  const planned = Object.entries(data.plan).filter(([date]) => date >= today)
  const due = (data.shopping ?? []).flatMap(({ status, date, piece: { id } }) => {
    const piece = data.items.find((p) => p.id === id)
    const days = (Date.parse(today) - Date.parse(localDate(new Date(date)))) / 86400000
    return status === 'bought' &&
      piece &&
      !piece.laundry &&
      !piece.stored &&
      days >= 5 &&
      days <= 28 &&
      !worn.some((w) => w.ids.includes(id)) &&
      !planned.some(([, look]) => look.ids.includes(id))
      ? [{ piece, days }]
      : []
  })
  // The earliest one has the least time left.
  return due.sort((a, b) => b.days - a.days)[0]
}

// Whether purchases get worn says more about shopping habits than any single one.
// A few purchases, or no log of what was worn, would say nothing yet.
export function purchasesWorn(data: Data) {
  const worn = new Set(data.worn?.flatMap((entry) => entry.ids))
  const owned = new Set(data.items.map((p) => p.id))
  const bought = (data.shopping ?? []).filter((e) => e.status === 'bought' && owned.has(e.piece.id))
  if (!worn.size || bought.length < 3) return
  return { bought: bought.length, worn: bought.filter((e) => worn.has(e.piece.id)).length }
}

// How a price sits with the monthly budget, before the shopper pays it.
export function budgetNote(data: Data, id: string, price: number | undefined, now: Date) {
  const { budgetCents: budget, shopping = [] } = data
  if (!budget || price === undefined) return
  const others = shopping.filter((e) => e.piece.id !== id)
  const left = budget - spending(others, now) - price
  return left < 0
    ? { over: true, text: euro(-left) + ' over your budget this month' }
    : { over: false, text: 'Leaves ' + euro(left) + ' of your budget this month' }
}

// What is left of the monthly budget before looking at anything new.
export function budgetLeft({ budgetCents: budget, shopping = [] }: Data, now: Date) {
  if (!budget) return
  const spent = spending(shopping, now)
  return { budget, spent, left: budget - spent }
}

// Browsers may send a retailer URL in the text field alongside the product name.
export function sharedProductLink(query: string) {
  const values = new URLSearchParams(query)
  return (
    productLink(values.get('url') ?? '') ??
    productLink(values.get('text')?.match(/https?:\/\/[^\s]+/i)?.[0] ?? '')
  )
}

// Store apps often share a short link that says nothing, next to the name of the item.
// The words serve only as a clue to the kind of piece and its color.
const address = /https?:\/\/\S+/gi
export function sharedWords(query: string) {
  const values = new URLSearchParams(query)
  const words = [values.get('title'), values.get('text')].join(' ').replace(address, ' ').trim()
  return words.slice(0, 260) || undefined
}

// People also paste that whole message into the field for a link.
export function pastedLink(text: string) {
  const links = text.match(address) ?? []
  const url = links.length === 1 ? productLink(links[0]) : undefined
  return url ? { url, words: text.replace(address, ' ').trim().slice(0, 260) || undefined } : undefined
}

function evaluate(entry: ShoppingEntry, data: Data, wardrobe: Piece[]) {
  const checked = checkPurchase(entry.piece, data, wardrobe)
  const decision = checked.decision(entry.focus ?? 'color')
  const { similar, coverage } = checked
  const hasCategory = wardrobe.some((p) => p.category === entry.piece.category)
  const outfits = coverage.rows.filter((r) => r.complete)
  const best = outfits.find((r) => !r.alternatives.length) ?? outfits[0]
  const close = similar.find((s) => s.visual >= 0.98)?.piece
  return { entry, decision, hasCategory, coverage, similar, outfits, best, close }
}

// A saved verdict belongs to the original check. Revisit only the open item
// with today's personal wardrobe, without changing its history or feedback.
export function reviewWish(data: Data, entry: ShoppingEntry) {
  const wardrobe = data.items.filter(isPersonal)
  if (!wardrobe.length)
    return {
      verdict: undefined,
      reason: 'A top, bottoms and shoes are enough to start checking outfits.',
    }
  const { decision, coverage, similar, close } = evaluate(entry, data, wardrobe)
  const { complete, covered } = coverage
  const { verdict, alternative } = decision
  if (
    verdict === 'Need more information' ||
    close?.laundry ||
    (verdict === 'Think twice' && (close || !alternative || similar.some((s) => s.piece.laundry)))
  )
    return { verdict, reason: decision.explanation }
  if (!covered)
    return {
      verdict,
      reason: complete + ' outfits with your clothes. We found no similar piece in your wardrobe.',
    }
  // One garment can cover fewer looks than all the alternatives together.
  const withWhat =
    alternative && decision.covered === covered ? 'your ' + garment(alternative) : 'pieces you own'
  const count =
    covered < complete ? covered + ' of ' + complete : complete === 2 ? 'both' : 'all ' + complete
  const looks = complete === 1 ? 'this outfit' : count + ' outfits'
  const owned = withWhat[0].toUpperCase() + withWhat.slice(1)
  const works = /[^s]s$|own$/.test(withWhat) ? ' already work in ' : ' already works in '
  return { verdict, reason: owned + works + looks + '.' }
}

// What each saved find would add today, for telling a long wishlist apart.
export function wishVerdicts(data: Data, entries: ShoppingEntry[]) {
  const wardrobe = data.items.filter(isPersonal)
  const verdicts = new Map<string, { verdict: Verdict; added: number }>()
  if (!wardrobe.length) return verdicts
  for (const entry of entries) {
    const { decision, coverage } = evaluate(entry, data, wardrobe)
    verdicts.set(entry.piece.id, { verdict: decision.verdict, added: coverage.uncovered })
  }
  return verdicts
}

type Verdict = Decision['verdict']
export const wishOrders = ['Newest', 'Best match', 'Price'] as const
export type WishOrder = (typeof wishOrders)[number]
const preferred: Verdict[] = ['Great addition', 'Think twice', 'Need more information', 'Probably skip']

// Entries arrive newest first, which also settles every tie.
export function sortWishes(
  entries: ShoppingEntry[],
  order: WishOrder,
  verdicts: ReturnType<typeof wishVerdicts>,
) {
  if (order === 'Newest') return entries
  if (order === 'Price')
    return [...entries].sort((a, b) => {
      const [x, y] = [a.priceCents ?? Infinity, b.priceCents ?? Infinity]
      return x === y ? 0 : x - y
    })
  const rank = ({ piece }: ShoppingEntry) => {
    const found = verdicts.get(piece.id)
    return found ? preferred.indexOf(found.verdict) : preferred.length
  }
  const added = ({ piece }: ShoppingEntry) => verdicts.get(piece.id)?.added ?? 0
  return [...entries].sort((a, b) => rank(a) - rank(b) || added(b) - added(a))
}

// Only two example finds and an empty personal wardrobe can opt into the demo.
export function compareWishes(data: Data, first: ShoppingEntry, second: ShoppingEntry) {
  const personal = data.items.filter(isPersonal)
  const demo =
    !personal.length &&
    !!data.items.length &&
    [first, second].every((e) => !isPersonal(e.piece) && examples.some((x) => x.id === e.piece.id))
  const wardrobe = demo ? data.items : personal
  const finds = [evaluate(first, data, wardrobe), evaluate(second, data, wardrobe)]
  return { demo, count: wardrobe.length, finds, ...weigh(finds, wardrobe) }
}

type Find = ReturnType<typeof evaluate>

function weigh(finds: Find[], wardrobe: Piece[]) {
  const missing = finds.find((item) => !item.hasCategory)
  if (!wardrobe.length)
    return {
      title: 'Add a few favorites first.',
      reason: 'Add a top, bottoms and shoes you own to start comparing outfits.',
    }
  if (missing)
    return {
      title: 'More pieces would help.',
      reason:
        'Add some ' +
        missing.entry.piece.category.toLowerCase() +
        ' to check for similar pieces before you decide.',
    }
  if (finds.some((f) => f.coverage.complete < 2 || f.decision.verdict === 'Need more information'))
    return {
      title: 'Too few looks to choose.',
      reason:
        'Try adding more pieces you wear together, including shoes. Each find needs at least two complete looks for a recommendation.',
    }
  const [a, b] = finds
  const label = (f: Find) =>
    a.entry.piece.name === b.entry.piece.name
      ? f === a
        ? 'The first find'
        : 'The second find'
      : f.entry.piece.name
  if (!a.coverage.uncovered && !b.coverage.uncovered)
    return {
      title: 'Try the similar pieces first.',
      reason: 'Pieces in this wardrobe already work in every outfit shown.',
    }
  if (finds.some((f) => f.similar.some((s) => s.piece.laundry)))
    return {
      title: 'Check again after laundry.',
      reason: 'A similar piece is unavailable. The comparison could change when it’s clean.',
    }
  // A conflicting tag can prevent a close visual match from being counted as
  // a swap. That uncertainty isn't evidence that the find adds more outfits.
  const uncertain = finds.find((f) => f.close && f.decision.verdict === 'Think twice')
  if (uncertain?.close)
    return {
      title: 'Check the close match first.',
      reason:
        label(uncertain) +
        ' and your ' +
        garment(uncertain.close) +
        ' look similar. Some outfits may already be possible.',
    }
  const [more, less] = a.coverage.uncovered > b.coverage.uncovered ? [a, b] : [b, a]
  if (more.coverage.uncovered !== less.coverage.uncovered && more.decision.verdict !== 'Probably skip')
    return {
      // A doubtful find can still be the better of two, but that is no advice to buy it.
      title:
        (more.decision.verdict === 'Think twice' ? 'Better of the two · ' : 'Our pick · ') + label(more),
      reason:
        `It adds ${more.coverage.uncovered} new ${more.coverage.uncovered === 1 ? 'outfit' : 'outfits'}. ` +
        (less.coverage.uncovered
          ? `The other one adds ${less.coverage.uncovered}.`
          : 'The other one adds none, because similar pieces you own already work in its outfits.') +
        (a.decision.verdict === 'Think twice' && b.decision.verdict === 'Think twice'
          ? ' You may not need either.'
          : ''),
    }
  if (more.coverage.uncovered === less.coverage.uncovered) {
    const pa = a.entry.priceCents,
      pb = b.entry.priceCents
    if (
      pa !== undefined &&
      pb !== undefined &&
      pa !== pb &&
      a.decision.verdict === b.decision.verdict &&
      a.decision.verdict !== 'Probably skip'
    )
      return {
        title: 'Lower price for the same variety',
        reason:
          label(pa < pb ? a : b) +
          ' · ' +
          euro(Math.abs(pa - pb)) +
          ' less. Both add the same number of new outfits.',
      }
  }
  return {
    title: 'No clear winner.',
    reason: 'Look at the outfits and choose the one you would actually wear more often.',
  }
}

// Wanting something for a few weeks says more than wanting it in the shop.
export function waited(since: number, now: number) {
  const days = (now - since) / 86400000
  const weeks = Math.floor(days / 7)
  if (weeks < 3) return
  const months = Math.floor(days / 30.4)
  if (weeks < 9) return weeks + ' weeks'
  return months < 24 ? months + ' months' : Math.floor(months / 12) + ' years'
}

// A wishlist someone else can shop from, with prices and store links where they are known.
export function wishlistText(entries: ShoppingEntry[]) {
  return [
    'My wishlist',
    ...entries.map(({ piece, priceCents, url }) =>
      [
        '• ' + piece.name + (priceCents ? ' · ' + euro(priceCents) : ''),
        ...(url && productLink(url) ? ['  ' + productLink(url)] : []),
      ].join('\n'),
    ),
  ].join('\n')
}
