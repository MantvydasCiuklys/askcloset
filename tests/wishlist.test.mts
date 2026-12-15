import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compareWishes, type ShoppingEntry } from '../src/journal.ts'
import { checkPurchase, examples } from '../src/purchase.ts'
import { freshData, type Piece } from '../src/stylist.ts'

const wish = (piece: Piece, priceCents?: number): ShoppingEntry => ({
  piece,
  priceCents,
  status: 'wish',
  date: 1,
})
const cardigan = wish(examples[0], 7900),
  boots = wish(examples[3], 9950)

test('compares full outfits and alternatives, preserving the original wishes and preference', () => {
  const data = freshData()
  const first: ShoppingEntry = { ...cardigan, focus: 'both' }
  data.shopping = [first, boots]
  const before = JSON.stringify(data)
  const { finds, demo, count, title } = compareWishes(data, first, boots)
  assert.ok(demo)
  assert.equal(count, data.items.length)
  assert.match(title, /black ankle boots/i)
  assert.equal(
    finds[0].decision.verdict,
    checkPurchase(first.piece, data, data.items).decision('both').verdict,
  )
  assert.equal(finds[0].coverage.uncovered, 0)
  assert.ok(finds[1].coverage.uncovered > 0)
  assert.ok(finds[1].best)
  assert.ok(finds.every((f) => f.outfits.every((r) => r.idea.items.some((p) => p.category === 'Shoes'))))
  assert.equal(JSON.stringify(data), before)
})

test('a real find, even paired with an example, never uses sample clothing', () => {
  const actual = wish({ ...examples[0], id: 'store', photo: 'photo1' })
  const data = freshData()
  const empty = compareWishes(data, boots, actual)
  assert.equal(empty.demo, false)
  assert.equal(empty.count, 0)
  assert.ok(empty.finds.every((f) => !f.best && !f.similar.length))
  const jeans = data.items.find((p) => p.id === 'jeans')!
  data.items.push({ ...jeans, id: 'own-jeans', photo: 'photo2' })
  for (const second of [actual, cardigan]) {
    const result = compareWishes(data, boots, second)
    assert.equal(result.demo, false)
    assert.equal(result.count, 1)
    assert.ok(result.finds.every((f) => !f.best))
    assert.ok(result.finds[1].coverage.rows.some((r) => !r.complete))
    assert.match(result.title, /more pieces/i)
  }
})

test('price breaks a tie only when the two finds add the same variety', () => {
  const data = freshData()
  const other = wish({ ...boots.piece, id: 'other', name: 'Suede boots', photo: 'photo1' }, 7500)
  const real = { ...data, items: data.items.map((p) => ({ ...p, photo: 'photo-' + p.id })) }
  assert.match(compareWishes(real, boots, other).reason, /€24.50/)
  assert.doesNotMatch(compareWishes(real, boots, { ...other, priceCents: undefined }).reason, /€/)
  assert.doesNotMatch(compareWishes(data, boots, other).reason, /€/)
})
