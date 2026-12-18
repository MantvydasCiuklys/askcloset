import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshData, type Piece } from '../src/stylist.ts'
import { checkPurchase, examples } from '../src/purchase.ts'
import { references } from '../src/references.ts'

const data = freshData()
const owned = (id: string) => data.items.find((p) => p.id === id)!
const [cherry, bomber, , boots] = examples
const cardigan = (color: string): Piece => ({
  ...cherry,
  name: color + ' cardigan',
  color,
  id: color + '-cardigan',
  buttonFront: true,
})
const skirt = (color: string): Piece => ({
  ...owned('satin'),
  name: color + ' skirt',
  color,
  id: color + '-skirt',
  material: 'Cotton',
})
const cream = cardigan('Cream')
const red = cardigan('Red')
const yellow = cardigan('Yellow')
const shoes = owned('sneakers')

test('coverage is the union of separately compatible swaps, never the number of pairings', () => {
  const result = checkPurchase(cream, data, [
    red,
    yellow,
    skirt('Yellow'),
    skirt('Red'),
    skirt('Green'),
    shoes,
  ])
  const { rows, ...counts } = result.coverage
  assert.deepEqual(counts, { complete: 3, covered: 2, uncovered: 1 })
  assert.equal(result.decision('feature').covered, 1)
  assert.equal(rows.length, result.ideas.length)
  for (const [i, row] of rows.entries()) {
    assert.equal(row.idea, result.ideas[i])
    assert.ok(row.complete)
    const color = row.idea.items[1].color
    assert.deepEqual(
      row.alternatives.map((p) => p.color),
      color === 'Green' ? [] : [color],
    )
    assert.ok(row.alternatives.every((p) => result.canSwap(row.idea, p)))
  }
})

test('a personal red sweater and button-front cardigan can each cover a look exactly once', () => {
  const store = { ...red, photo: 'store' }
  const sweater = { ...owned('knit'), id: 'my-red-sweater', photo: 'photo-1' }
  const butter = { ...yellow, photo: 'photo-2' }
  const result = checkPurchase(store, data, [sweater, butter, owned('jeans'), owned('cream'), shoes])
  const { rows, ...counts } = result.coverage
  assert.deepEqual(counts, { complete: 2, covered: 2, uncovered: 0 })
  assert.ok(rows.every((row) => row.alternatives.length === 2))
  assert.equal(result.decision('color').alternative, sweater)
  assert.equal(result.decision('feature').alternative, butter)
  assert.equal(result.decision('both').headline, 'Red with buttons would be new.')
  const sample = checkPurchase(cherry, data, data.items)
  assert.equal(sample.coverage.covered, 5)
  for (const { alternatives } of sample.coverage.rows) {
    assert.deepEqual(
      alternatives.map((p) => p.id),
      ['knit', 'butter'],
    )
  }
})

test('partial ideas stay accessible but cannot change complete, covered or uncovered totals', () => {
  const empty = checkPurchase(cream, data, [])
  assert.deepEqual(empty.coverage, { complete: 0, covered: 0, uncovered: 0, rows: [] })
  const partial = checkPurchase(cream, data, [red, skirt('Red')])
  assert.equal(partial.coverage.complete, 0)
  assert.equal(partial.decision('feature').covered, 0)
  assert.equal(partial.coverage.rows[0].complete, false)
  assert.deepEqual(partial.coverage.rows[0].alternatives, [red])
  const mixed = checkPurchase(cream, data, [
    yellow,
    red,
    skirt('Red'),
    skirt('Yellow'),
    { ...shoes, color: 'Yellow' },
  ])
  const { rows, ...counts } = mixed.coverage
  assert.deepEqual(counts, { complete: 1, covered: 1, uncovered: 0 })
  assert.equal(rows.length, 2)
  assert.ok(rows.some((row) => !row.complete && row.alternatives.includes(red)))
})

test('a broad category or color and fabric alone cannot prove a substitution', () => {
  const hoodie = { ...cream, name: 'Cream hoodie', id: 'hoodie', buttonFront: false }
  const wardrobe = [hoodie, owned('shirt'), owned('jeans'), shoes]
  const result = checkPurchase(cream, data, wardrobe)
  assert.equal(result.coverage.uncovered, 1)
  assert.equal(result.coverage.covered, 0)
  assert.equal(result.canSwap(result.ideas[0], hoodie), false)
  assert.equal(result.canSwap(result.ideas[0], owned('shirt')), false)
  const jacket = checkPurchase(bomber, data, data.items)
  assert.ok(jacket.coverage.rows.every((row) => !row.alternatives.includes(owned('suede'))))
  const footwear = checkPurchase(boots, data, data.items)
  assert.ok(footwear.coverage.complete > 0)
  assert.equal(footwear.coverage.uncovered, footwear.coverage.complete)
})

test('near duplicates in laundry still warn without adding any wearable rows', () => {
  const inLaundry = { ...owned('shirt'), laundry: true }
  const candidate = { ...owned('shirt'), id: 'find', visual: references.shirt }
  const wardrobe = [inLaundry, owned('jeans'), shoes]
  const result = checkPurchase(candidate, data, wardrobe)
  assert.equal(result.coverage.uncovered, 1)
  assert.equal(result.coverage.covered, 0)
  assert.equal(result.decision('both').verdict, 'Probably skip')
  assert.match(result.decision('both').explanation, /laundry/)
  const cleaned = checkPurchase(candidate, data, [
    { ...inLaundry, laundry: false },
    ...wardrobe.slice(1),
  ])
  assert.equal(cleaned.coverage.covered, 1)
  const conflict = checkPurchase(candidate, data, [
    { ...inLaundry, category: 'Outerwear', laundry: false },
    ...wardrobe.slice(1),
  ])
  assert.equal(conflict.coverage.covered, 0)
  assert.equal(conflict.decision('color').verdict, 'Think twice')
})

test('reuploads, duplicate records and changing bags do not multiply base looks', () => {
  const jeans = owned('jeans')
  const copy = { ...jeans, id: 'jeans-reupload', visual: references.jeans }
  const items = [yellow, yellow, jeans, copy, shoes, owned('tote'), owned('blackbag'), owned('hoops')]
  const result = checkPurchase(cream, data, items)
  assert.equal(result.coverage.complete, 1)
  assert.equal(result.coverage.rows.length, 1)
  assert.deepEqual(result.coverage.rows[0].alternatives, [yellow])
})

test('restore rebuilds a valid saved combination in order without changing coverage', () => {
  const result = checkPurchase(cherry, data, data.items)
  const ids = ['cherry', 'heels', 'cream', 'glasses']
  const previous = structuredClone(result.coverage)
  const restored = result.restore({ ids, occasion: 'Evening' })
  assert.ok(restored)
  assert.equal(restored.occasion, 'Evening')
  assert.deepEqual(
    restored.items.map((p) => p.id),
    ids,
  )
  assert.match(restored.tip, /ecru jeans/)
  assert.equal(result.canSwap(restored, owned('butter')), true)
  assert.deepEqual(result.coverage, previous)
  assert.ok(result.restore({ ids: ['cherry', 'jeans'], occasion: 'Everyday' }))
  const footwear = checkPurchase(boots, data, data.items)
  assert.ok(footwear.restore({ ids: ['boots', 'dress'], occasion: 'Date night' }))
})

test('restore rejects missing items, missing bases, duplicate slots, laundry and newly clashing pieces', () => {
  const pieces = [
    skirt('Red'),
    skirt('Green'),
    { ...shoes, color: 'Red' },
    { ...owned('jeans'), laundry: true },
  ]
  const result = checkPurchase(cream, data, pieces)
  for (const rest of [
    [],
    ['sneakers'],
    ['not-in-wardrobe'],
    ['Red-skirt', 'Red-skirt'],
    ['Red-skirt', 'Green-skirt'],
    ['jeans', 'sneakers'],
    ['Green-skirt', 'sneakers'],
  ]) {
    assert.equal(result.restore({ ids: [cream.id, ...rest], occasion: 'Work' }), undefined)
  }
  assert.equal(result.restore({ ids: ['different', 'Red-skirt'], occasion: 'Work' }), undefined)
  assert.ok(result.restore({ ids: [cream.id, 'Red-skirt', 'sneakers'], occasion: 'Work' }))
})

test('buying keeps a chosen look in laundry without recommending unavailable or stale pieces', () => {
  const jeans = { ...owned('jeans'), laundry: true }
  const dirtyShoes = { ...shoes, laundry: true }
  const look = { ids: [cherry.id, jeans.id, shoes.id], occasion: 'Everyday' as const }
  const result = checkPurchase(cherry, data, [jeans, dirtyShoes])
  assert.equal(result.restore(look), undefined)
  assert.deepEqual(result.restore(look, 'save')?.items, [cherry, jeans, dirtyShoes])
  assert.equal(result.coverage.complete, 0)
  assert.equal(result.ideas.length, 0)
  assert.equal(result.pairs.length, 0)

  for (const invalid of [
    [jeans],
    [jeans, { ...dirtyShoes, category: 'Bottoms' as const }],
    [{ ...jeans, tagSuggestion: { name: 'Jeans', category: 'Bottoms' as const } }, dirtyShoes],
    [jeans, { ...dirtyShoes, id: 'another-pair' }],
  ]) {
    assert.equal(checkPurchase(cherry, data, invalid).restore(look, 'save'), undefined)
  }
  const clean = checkPurchase(cherry, data, [owned('jeans'), shoes])
  assert.deepEqual(
    clean.restore(look)?.items.map((p) => p.id),
    look.ids,
  )
})
