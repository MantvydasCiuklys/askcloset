import test from 'node:test'
import assert from 'node:assert/strict'
import { basicPiece } from '../src/basics.ts'
import { wardrobeOverview } from '../src/overview.ts'
import { freshData, type Data } from '../src/stylist.ts'

const today = '2027-03-28'
const tee = { ...basicPiece('tee', 'White', 'tee'), paidCents: 2000 }
const shirt = { ...basicPiece('shirt', 'White', 'shirt'), color: 'white', paidCents: 5000 }
const jeans = basicPiece('jeans', 'Blue', 'jeans')
const items = [tee, shirt, jeans]
const wear = (date: string, ...ids: string[]) => ({ date, ids, occasion: 'Everyday' as const })
const data: Data = {
  ...freshData(),
  items,
  worn: [
    wear('2027-03-27', 'tee', 'jeans'),
    wear('2027-03-20', 'tee'),
    wear('2027-01-02', 'shirt'),
    wear('2027-01-01', 'shirt'),
  ],
}

test('an overview counts types, colors, prices and recent wear', () => {
  const found = wardrobeOverview(data, items, today)
  assert.deepEqual(found.kinds, [
    { name: 'Tops', count: 2 },
    { name: 'Bottoms', count: 1 },
  ])
  assert.deepEqual(found.colors, [
    { name: 'White', count: 2 },
    { name: 'Blue', count: 1 },
  ])
  assert.deepEqual(found.paid, { cents: 7000, count: 2 })
  assert.equal(found.recent, 2)
  assert.equal(found.resting, 1)
  assert.deepEqual(
    found.best.map(({ item, cents }) => [item.id, cents]),
    [
      ['tee', 1000],
      ['shirt', 2500],
    ],
  )
})

test('a purchase speaks for its price, and nothing is guessed', () => {
  const purchase = { piece: tee, status: 'bought' as const, priceCents: 900, date: 1 }
  assert.equal(wardrobeOverview({ ...data, shopping: [purchase] }, items, today).paid.cents, 5900)
  const bare = wardrobeOverview({ ...data, worn: undefined }, [jeans], today)
  assert.deepEqual(bare.paid, { cents: 0, count: 0 })
  assert.equal(bare.logged, false)
  assert.equal(bare.resting, 0)
  assert.deepEqual(bare.best, [])
  // One wear says nothing about value yet, and neither does a free piece.
  const once = { ...data, worn: [wear('2027-03-27', 'tee')] }
  assert.deepEqual(wardrobeOverview(once, items, today).best, [])
})

test('clothes only count as unworn once the log covers a month, and never in storage', () => {
  const recent = { ...data, worn: data.worn!.slice(0, 2) }
  assert.equal(wardrobeOverview(recent, items, today).resting, 0)
  const stored = items.map((p) => (p === shirt ? { ...p, stored: true as const } : p))
  assert.equal(wardrobeOverview(data, stored, today).resting, 0)
})

test('clothes that do the same job are shown together, the most worn first', () => {
  const named = (id: string, name: string, color = 'White') => ({ ...tee, id, name, color })
  const pieces = [
    named('spare', 'White T-shirt'),
    named('tee', 'White tee'),
    named('long', 'White long sleeve T-shirt'),
    named('black', 'Black T-shirt', 'Black'),
    jeans,
  ]
  assert.deepEqual(
    wardrobeOverview(data, pieces, today).alike.map((g) => g.map(({ item, days }) => [item.id, days])),
    [
      [
        ['tee', 2],
        ['spare', 0],
        ['long', 0],
      ],
    ],
  )
  assert.deepEqual(wardrobeOverview(data, items, today).alike, [])
})
