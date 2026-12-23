import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  budgetLeft,
  budgetNote,
  euro,
  euroCents,
  productLink,
  purchasesWorn,
  savings,
  sortWishes,
  spending,
  sharedProductLink,
  untried,
  upsertEntry,
  waited,
  wishlistText,
  type ShoppingEntry,
} from '../src/journal.ts'
import { examples } from '../src/purchase.ts'
import { freshData } from '../src/stylist.ts'

test('a purchase nobody has worn is brought up while it may still go back', () => {
  const now = new Date(2026, 11, 18, 9)
  const [boots, bag] = examples.map((p, i) => ({ ...p, id: 'buy-' + i }))
  const bought = (piece: typeof boots, day: number): ShoppingEntry => ({
    piece,
    status: 'bought',
    date: new Date(2026, 11, day, 23).getTime(),
  })
  const worn = [{ ids: ['other'], occasion: 'Work' as const, date: '2026-12-15' }]
  const data = {
    ...freshData(),
    items: [boots, bag],
    shopping: [bought(boots, 8), bought(bag, 3)],
    worn,
    plan: {},
  }
  assert.deepEqual(untried(data, now), { piece: bag, days: 15 })
  const wears = (id: string) => [...worn, { ids: [id], occasion: 'Work' as const, date: '2026-12-16' }]
  assert.equal(untried({ ...data, worn: wears('buy-1') }, now)?.piece, boots)
  // Without a wear history nothing is known, and a few days are too soon to ask.
  assert.equal(untried({ ...data, worn: [] }, now), undefined)
  assert.equal(untried({ ...data, shopping: [bought(boots, 14)] }, now), undefined)
  // Planned, put away or no longer owned.
  const look = { ids: ['buy-0'], title: '', story: '', occasion: 'Work' as const }
  const one = { ...data, shopping: [bought(boots, 8)] }
  assert.equal(untried({ ...one, plan: { '2026-12-20': look } }, now), undefined)
  assert.equal(untried({ ...one, plan: { '2026-12-10': look } }, now)?.piece, boots)
  assert.equal(untried({ ...one, items: [{ ...boots, stored: true }] }, now), undefined)
  assert.equal(untried({ ...one, items: [bag] }, now), undefined)
})

test('euro entries support comma or point and reject invalid or ambiguous values', () => {
  assert.equal(euroCents(' 79 '), 7900)
  assert.equal(euroCents('17,5'), 1750)
  assert.equal(euroCents('1.15'), 115)
  assert.equal(euroCents('0'), 0)
  for (const input of [
    '',
    ' ',
    '-30',
    '32,401',
    '1e2',
    '€77',
    '12 100',
    'Infinity',
    '99999999999999999999',
  ]) {
    assert.equal(euroCents(input), undefined)
  }
})

test('links preserve retailer parameters and allow only full HTTP(S) links without credentials', () => {
  const url = 'https://store.example.com/p/123?variant=red&size=1#notes'
  assert.equal(productLink(' ' + url + ' '), url)
  assert.equal(productLink('http://store.example.com'), 'http://store.example.com/')
  for (const link of [
    '',
    'javascript:alert(1)',
    'data:text/html,test',
    'file:///path',
    '//shop.example',
    'https://',
    'https://a:b@shop.example',
    'https://x a',
    'https://example.com/a\nnext',
  ]) {
    assert.equal(productLink(link), undefined)
  }
})

test('only manually priced skips count, and changing a decision replaces earlier savings', () => {
  const first: ShoppingEntry = { date: 1, piece: examples[0], priceCents: 7900, status: 'skipped' }
  const second: ShoppingEntry = { date: 2, piece: examples[1], status: 'skipped' }
  const entries = upsertEntry([first], second)
  assert.deepEqual(savings(entries), { cents: 7900, count: 1 })
  const edited = upsertEntry(entries, { ...first, priceCents: 6799 })
  assert.deepEqual(savings(edited), { cents: 6799, count: 1 })
  assert.equal(edited[0], second)
  const wish = upsertEntry(edited, { ...first, date: 3, status: 'wish' })
  assert.equal(wish.length, 2)
  assert.deepEqual(savings(wish), { cents: 0, count: 0 })
  assert.deepEqual(savings([{ ...first, status: 'bought', date: 4 }, ...entries]), {
    cents: 0,
    count: 0,
  })
  assert.deepEqual(savings([...entries, first]), { cents: 7900, count: 1 })
  assert.equal(entries[1], first)
})

test('shared products accept a standalone web URL or one embedded in text', () => {
  assert.equal(
    sharedProductLink('?text=Summer+top+https%3A%2F%2Fshop.example%2Ftop%3Fsize%3DM'),
    'https://shop.example/top?size=M',
  )
  assert.equal(sharedProductLink('?url=https%3A%2F%2Fshop.example%2Fp'), 'https://shop.example/p')
  assert.equal(sharedProductLink('?url=javascript%3Avoid%280%29'), undefined)
})

test('spending counts priced purchases from this calendar month only', () => {
  const piece = examples[0]
  const at = (day: number, month = 11) => new Date(2026, month, day, 12).getTime()
  const entries: ShoppingEntry[] = [
    { piece, status: 'bought', priceCents: 12000, date: at(22) },
    { piece, status: 'bought', date: at(20) },
    { piece, status: 'skipped', priceCents: 4900, date: at(19) },
    { piece, status: 'bought', priceCents: 500, date: at(1) },
    { piece, status: 'bought', priceCents: 900, date: at(30, 10) },
  ]
  assert.equal(spending(entries, new Date(2026, 11, 31)), 12500)
})

test('large totals are grouped by thousands', () => {
  assert.deepEqual([0, 45, 99999, 100000, 123456789].map(euro), [
    '€0.00',
    '€0.45',
    '€999.99',
    '€1,000.00',
    '€1,234,567.89',
  ])
})

test('a shared wishlist lists prices and store links where they are known', () => {
  const entry = (name: string, more: object) => ({
    piece: { ...examples[0], name },
    status: 'wish' as const,
    date: 1,
    ...more,
  })
  const text = wishlistText([
    entry('Green skirt', { priceCents: 6000, url: 'https://shop.example/skirt' }),
    entry('Black bag', { url: 'not a link' }),
  ])
  assert.equal(text, 'My wishlist\n• Green skirt · €60.00\n  https://shop.example/skirt\n• Black bag')
})

test('a find that has waited a few weeks says for how long', () => {
  const day = 86400000
  const after = (days: number) => waited(1000, 1000 + days * day)
  assert.equal(after(20), undefined)
  assert.equal(after(21), '3 weeks')
  assert.equal(after(62), '8 weeks')
  assert.equal(after(64), '2 months')
  assert.equal(after(365), '12 months')
  assert.equal(after(800), '2 years')
})

test('a wishlist sorts by what suits the wardrobe and by price', () => {
  const wish = (id: string, priceCents?: number): ShoppingEntry => ({
    piece: { ...examples[0], id },
    status: 'wish',
    date: 1,
    priceCents,
  })
  const list = [wish('covered', 100), wish('few'), wish('many', 300), wish('unknown', 200)]
  const verdicts = new Map([
    ['covered', { verdict: 'Probably skip' as const, added: 0 }],
    ['few', { verdict: 'Great addition' as const, added: 2 }],
    ['many', { verdict: 'Great addition' as const, added: 5 }],
    ['unknown', { verdict: 'Need more information' as const, added: 0 }],
  ])
  const ids = (order: Parameters<typeof sortWishes>[1]) =>
    sortWishes(list, order, verdicts).map((e) => e.piece.id)
  assert.deepEqual(ids('Newest'), ['covered', 'few', 'many', 'unknown'])
  assert.deepEqual(ids('Best match'), ['many', 'few', 'unknown', 'covered'])
  assert.deepEqual(ids('Price'), ['covered', 'unknown', 'many', 'few'])
})

test('a price is weighed against what is left of this month’s budget', () => {
  const now = new Date(2026, 11, 18, 12)
  const bought = (id: string, priceCents: number, month = 11): ShoppingEntry => ({
    piece: { ...examples[0], id },
    status: 'bought',
    date: new Date(2026, month, 5, 12).getTime(),
    priceCents,
  })
  const shopping = [bought('a', 4000), bought('b', 9000, 10)]
  const data = { ...freshData(), shopping, budgetCents: 10000 }
  assert.deepEqual(budgetNote(data, 'new', 5000, now), {
    over: false,
    text: 'Leaves €10.00 of your budget this month',
  })
  assert.deepEqual(budgetNote(data, 'new', 8050, now), {
    over: true,
    text: '€20.50 over your budget this month',
  })
  // Checking a purchase again must not count it twice.
  assert.equal(budgetNote(data, 'a', 4000, now)?.text, 'Leaves €60.00 of your budget this month')
  assert.equal(budgetNote(data, 'new', undefined, now), undefined)
  assert.equal(budgetNote({ ...data, budgetCents: undefined }, 'new', 100, now), undefined)
  assert.deepEqual(budgetLeft(data, now), { budget: 10000, spent: 4000, left: 6000 })
  assert.equal(budgetLeft({ ...data, budgetCents: undefined }, now), undefined)
})

test('purchases are compared with what was worn once there are a few of them', () => {
  const pieces = freshData().items.slice(0, 4)
  const shopping = pieces.map((piece) => ({ piece, status: 'bought' as const, date: 1 }))
  const worn = [{ date: '2027-01-10', ids: [pieces[0].id], occasion: 'Work' as const }]
  // A purchase that has since left the wardrobe is not counted.
  const data = { ...freshData(), items: pieces.slice(0, 3), shopping, worn }
  assert.deepEqual(purchasesWorn(data), { bought: 3, worn: 1 })
  assert.equal(purchasesWorn({ ...data, shopping: shopping.slice(0, 2) }), undefined)
  assert.equal(purchasesWorn({ ...data, worn: undefined }), undefined)
})
