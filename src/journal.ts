import { isPersonal, type Data, type Occasion, type Piece } from './stylist.ts'
import { checkPurchase, examples, type Focus } from './purchase.ts'

export type ShoppingEntry = {
  piece: Piece
  status: 'wish' | 'skipped' | 'bought'
  priceCents?: number
  url?: string
  date: number
  verdict?: string
  helpful?: boolean
  focus?: Focus
  look?: { occasion: Occasion; ids: string[] }
}

export const euro = (cents: number) => '€' + (cents / 100).toFixed(2)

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
  return [entry, ...entries.filter((e) => e.piece.id !== entry.piece.id)].sort((a, b) => b.date - a.date)
}

export function savings(entries: ShoppingEntry[]) {
  // Entries are newest first. Reconsidering a skip replaces its contribution.
  const counted = new Set<string>()
  let cents = 0,
    count = 0
  for (const { piece, priceCents, status } of entries) {
    if (counted.has(piece.id)) continue
    counted.add(piece.id)
    if (status === 'skipped' && priceCents !== undefined) {
      cents += priceCents
      count++
    }
  }
  return { cents, count }
}

// Browsers may send a retailer URL in the text field alongside the product name.
export function sharedProductLink(query: string) {
  const values = new URLSearchParams(query)
  return (
    productLink(values.get('url') ?? '') ??
    productLink(values.get('text')?.match(/https?:\/\/[^\s]+/i)?.[0] ?? '')
  )
}

// Only two example finds and an empty personal wardrobe can opt into the demo.
export function compareWishes(data: Data, first: ShoppingEntry, second: ShoppingEntry) {
  const personal = data.items.filter(isPersonal)
  const demo =
    !personal.length &&
    !!data.items.length &&
    [first, second].every((e) => !isPersonal(e.piece) && examples.some((x) => x.id === e.piece.id))
  const wardrobe = demo ? data.items : personal
  function evaluate(entry: ShoppingEntry) {
    const checked = checkPurchase(entry.piece, data, wardrobe)
    const decision = checked.decision(entry.focus ?? 'color')
    const { similar, coverage } = checked
    const hasCategory = wardrobe.some((p) => p.category === entry.piece.category)
    const outfits = coverage.rows.filter((r) => r.complete)
    const best = outfits.find((r) => !r.alternatives.length) ?? outfits[0]
    return { entry, decision, hasCategory, coverage, similar, outfits, best }
  }
  const finds = [evaluate(first), evaluate(second)]
  const advice = weigh(finds, wardrobe)
  return { demo, count: wardrobe.length, finds, ...advice }
}

type Find = {
  entry: ShoppingEntry
  decision: import('./purchase.ts').Decision
  coverage: import('./purchase.ts').Coverage
  hasCategory: boolean
  similar: { piece: Piece }[]
}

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
      reason: 'Every complete outfit shown has a substitute in this wardrobe.',
    }
  if (finds.some((f) => f.similar.some((s) => s.piece.laundry)))
    return {
      title: 'Check again after laundry.',
      reason: 'A similar piece is unavailable. The comparison could change when it’s clean.',
    }
  const [more, less] = a.coverage.uncovered > b.coverage.uncovered ? [a, b] : [b, a]
  if (more.coverage.uncovered !== less.coverage.uncovered && more.decision.verdict !== 'Probably skip')
    return {
      title: 'Our pick · ' + label(more),
      reason:
        'We found no substitute for this pick in ' +
        more.coverage.uncovered +
        (more.coverage.uncovered === 1 ? ' look. ' : ' looks. ') +
        (less.coverage.uncovered
          ? 'The other item has ' +
            less.coverage.uncovered +
            (less.coverage.uncovered === 1 ? ' such look.' : ' such looks.')
          : 'You can recreate all ' + less.coverage.complete + ' looks for the other item.'),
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
          ' less. Both have the same number of looks without a substitute.',
      }
  }
  return {
    title: 'No clear winner.',
    reason: 'Look at the outfits and choose the one you would actually wear more often.',
  }
}
