import test from 'node:test'
import assert from 'node:assert/strict'
import { basicPiece } from '../src/basics.ts'
import { checkPurchase, examples, sameType, similarTo } from '../src/purchase.ts'
import { references } from '../src/references.ts'
import { freshData, type Piece } from '../src/stylist.ts'

const [cardigan, , bag, boots] = examples
const data = freshData()
const white = basicPiece('tee', 'White', 'white')
const jeans = basicPiece('jeans', 'Blue', 'jeans-owned')
const trousers = basicPiece('pants', 'Black', 'pants-owned')
const sneakers = basicPiece('sneakers', 'White', 'sneakers-owned')
const heels = basicPiece('heels', 'Beige', 'heels-owned')
const closet = [white, jeans, trousers, sneakers, heels]

test('a visual resemblance with another kind of shoe is reviewable but cannot replace the find', () => {
  const find = { ...boots, photo: 'store', visual: [1, 0] }
  const leather = {
    ...sneakers,
    template: undefined,
    photo: 'owned',
    name: 'Black leather trainers',
    color: 'Black',
    material: 'Leather',
  }
  assert.equal(similarTo(find, [leather]).length, 0)
  for (const visual of [
    [0.94, 0.34],
    [1, 0],
  ]) {
    const other = { ...leather, visual }
    const result = checkPurchase(find, data, [white, jeans, trousers, other])
    assert.equal(result.similar[0].piece, other)
    assert.equal(result.similar[0].comparable, false)
    assert.equal(result.coverage.covered, 0)
    assert.equal(result.decision('color').verdict, 'Think twice')
  }
})

test('category-specific names distinguish a shirt dress, Oxford shoes and a T-shirt', () => {
  const shirt = basicPiece('shirt', 'White', 'shirt')
  const dress = basicPiece('dress', 'Black', 'dress')
  assert.ok(sameType(dress, { ...dress, template: undefined, name: 'Linen shirt dress' }))
  assert.ok(sameType(white, { ...shirt, template: undefined, name: 'Striped T‑shirt' }))
  assert.ok(!sameType(shirt, { ...white, name: 'A polo shirt' }))
  assert.ok(!sameType(heels, { ...heels, template: undefined, name: 'Brown Oxford shoes' }))
  assert.ok(!sameType(white, { ...white, category: 'Dresses', name: 'A dress' }))
})

test('a stale vector or conflicting labels cannot hide a shared photo or force a skip', () => {
  const find = { ...boots, photo: 'shared', visual: [1, 0] }
  const mine = { ...find, id: 'other', color: 'Brown', visual: [0, 1] }
  const check = checkPurchase(find, data, [...closet, mine])
  assert.equal(check.similar[0].visual, 1)
  assert.equal(check.decision('color').verdict, 'Think twice')
  assert.match(check.decision('color').explanation, /labels/)
  assert.equal(checkPurchase(find, data, [find]).similar.length, 0)
})

test('ranking recovers a wearable outfit when the highest-ranked pieces clash', () => {
  const red = basicPiece('tee', 'Red', 'red')
  const green = basicPiece('satin', 'Green', 'green')
  const blue = basicPiece('shirt', 'Blue', 'blue')
  const other = { ...bag, color: 'Cream' }
  const result = checkPurchase(other, data, [red, green, blue, sneakers])
  assert.equal(result.coverage.complete, 1)
  assert.equal(result.ideas[0].occasion, 'Everyday')
  assert.deepEqual(result.ideas[0].items, [other, blue, green, sneakers])
  assert.equal(result.withMatch(red), undefined)
  assert.deepEqual(result.withMatch(blue), result.ideas[0])
})

test('complete combinations rank ahead of partial ideas without losing the latter', () => {
  const top = { ...cardigan, color: 'Cream' }
  const bright = { ...jeans, color: 'Red', name: 'Red jeans' }
  const green = { ...sneakers, color: 'Green', name: 'Green sneakers' }
  const result = checkPurchase(top, data, [bright, trousers, green])
  assert.deepEqual(
    result.coverage.rows.map((row) => row.complete),
    [true, false],
  )
  assert.ok(result.ideas[0].items.includes(trousers))
  assert.ok(result.ideas[1].items.includes(bright))
})

test('a second record or a basic of an indistinguishable garment cannot inflate coverage', () => {
  const denim: Piece = { ...jeans, photo: 'denim-1', visual: references.jeans, template: undefined }
  const copy = {
    ...denim,
    photo: 'denim-2',
    id: 'second',
    visual: denim.visual!.map((n, i) => n + (i % 2 ? 3 : -3)),
  }
  const listed = { ...jeans, id: 'illustration' }
  const result = checkPurchase(cardigan, data, [denim, copy, listed, sneakers, white])
  assert.equal(result.ideas.length, 1)
  assert.equal(result.coverage.complete, 1)
  assert.equal(result.decision('color').verdict, 'Need more information')
})

test('different shoes with the same base are useful previews, not independent buying evidence', () => {
  const result = checkPurchase(cardigan, data, [white, jeans, sneakers, heels])
  assert.equal(result.coverage.complete, 2)
  assert.equal(result.decision('color').verdict, 'Need more information')
  assert.match(result.decision('color').headline, /different shoes/)
})

test('a positive recommendation needs usable comparison details and two distinct outfits', () => {
  const result = checkPurchase(boots, data, closet)
  const verdict = result.decision('color')
  assert.equal(verdict.verdict, 'Great addition')
  assert.match(verdict.explanation, /white t-shirt/i)
  assert.ok(result.ideas[0].tip.includes('hem'))
  const unlabeled = { ...sneakers, template: undefined, name: 'Favorite', color: '', visual: [0, 0] }
  const partial = checkPurchase(boots, data, [unlabeled, jeans, trousers, white])
  assert.equal(partial.decision('color').verdict, 'Need more information')
  for (const candidate of [
    { ...boots, tagSuggestion: { name: 'Handbag', category: 'Bags' as const } },
    { ...boots, color: '' },
    { ...boots, name: 'Maybe', visual: [0, 0] },
  ]) {
    const check = checkPurchase(candidate, data, closet)
    assert.ok(check.coverage.complete >= 2)
    assert.equal(check.decision('color').verdict, 'Need more information')
  }
})

test('an in-store check uses the chosen occasion and prioritizes practical layers in rain', () => {
  const trench = basicPiece('trench', 'Beige', 'coat')
  const suede = { ...sneakers, id: 'suede-shoes', material: 'Suede' }
  const glasses = basicPiece('glasses', 'Black', 'sun')
  const before = structuredClone(closet)
  const wet = { ...data, occasion: 'Travel' as const, weather: { temp: 8, condition: 'Rainy' as const } }
  const result = checkPurchase(cardigan, wet, [suede, glasses, trench, ...closet])
  const first = result.ideas[0]
  assert.equal(first.occasion, 'Travel')
  assert.ok(first.items.includes(trench))
  assert.ok(first.items.includes(sneakers))
  assert.ok(!first.items.includes(glasses))
  assert.deepEqual(closet, before)
})

test('the first pairing for each category comes from a jointly wearable outfit', () => {
  const favored = { ...white, id: 'red', name: 'Red T-shirt', color: 'Red' }
  const green = basicPiece('satin', 'Green', 'green')
  const blue = basicPiece('shirt', 'Blue', 'blue')
  const dressed = checkPurchase({ ...bag, color: 'Cream' }, data, [favored, green, blue, sneakers])
  assert.equal(dressed.pairs[0].piece, blue)
  assert.ok(dressed.pairs.slice(0, 3).every((m) => dressed.ideas[0].items.includes(m.piece)))
  const duplicated = [
    { ...white, photo: 'same' },
    { ...jeans, photo: 'same' },
  ]
  assert.equal(checkPurchase(boots, data, duplicated).ideas.length, 0)
})

test('incompatible evidence and unconfirmed details never force a buying decision', () => {
  const shirt = { ...cardigan, id: 'store', color: 'Grey', visual: references.cherry, buttonFront: true }
  const mine = { ...shirt, id: 'mine', color: 'Gray', buttonFront: false }
  const check = checkPurchase(shirt, data, [mine, ...closet])
  assert.equal(check.decision('color').verdict, 'Probably skip')
  assert.equal(check.decision('feature').verdict, 'Think twice')
  const vague = { ...shirt, name: 'Top' }
  const result = checkPurchase(vague, data, closet)
  assert.equal(result.coverage.complete >= 2, true)
  assert.equal(result.decision('color').verdict, 'Need more information')
})
