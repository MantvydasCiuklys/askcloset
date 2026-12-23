import assert from 'node:assert/strict'
import { test } from 'node:test'
import { basicPiece } from '../src/basics.ts'
import { compareWishes, type ShoppingEntry } from '../src/journal.ts'
import { checkPurchase, examples, similarTo } from '../src/purchase.ts'
import { references } from '../src/references.ts'
import {
  freshData,
  hasButtons,
  isPersonal,
  partOf,
  recommend,
  removePieces,
  stylingItems,
  wardrobeHint,
  type Piece,
} from '../src/stylist.ts'

const cardigan = basicPiece('cherry', 'Red', 'mine-1')
const jeans = basicPiece('jeans', 'Blue', 'mine-2')
const trousers = basicPiece('pants', 'Black', 'mine-3')
const sneakers = basicPiece('sneakers', 'White', 'mine-4')
const basics = [cardigan, jeans, trousers, sneakers]
const store: Piece = {
  ...examples[0],
  id: 'store',
  photo: 'store-photo',
  visual: references.cherry,
  buttonFront: true,
}

test('a wardrobe of basics survives a reload, sample removal and explicit sample styling', () => {
  const data = freshData()
  const sampleIds = data.items.map((p) => p.id)
  data.items.push(...JSON.parse(JSON.stringify(basics)))
  assert.deepEqual(stylingItems(data.items), basics)
  assert.ok(stylingItems(data.items, 'shirt').every((p) => !isPersonal(p)))
  const looks = recommend(data, 'Any style', cardigan.id, 0)
  assert.equal(looks.length, 2)
  for (const look of looks) {
    assert.ok(look.ids.includes(cardigan.id))
    assert.ok(partOf(data.items, look).every(isPersonal))
  }
  data.saved.push(looks[0])
  const personal = removePieces(data, sampleIds)
  assert.deepEqual(personal.items, basics)
  assert.deepEqual(personal.saved, [looks[0]])
  for (const p of personal.items) p.laundry = true
  assert.deepEqual(recommend(data, 'Any style', undefined, 0), [])
})

test('incomplete closets get a specific next step, including laundry and dress options', () => {
  assert.match(wardrobeHint([cardigan, jeans])!, /shoes/)
  assert.match(wardrobeHint([sneakers])!, /dress/)
  assert.match(wardrobeHint([cardigan, jeans, { ...sneakers, laundry: true }])!, /laundry/)
  assert.equal(wardrobeHint(basics), undefined)
})

test('a store photo can use a basic in complete looks without claiming a visual duplicate', () => {
  const data = freshData()
  const sweater = {
    ...data.items.find((p) => p.id === 'knit')!,
    id: 'mine-photo',
    photo: 'sweater-photo',
    visual: references.knit,
  }
  const { similar, coverage, decision, canSwap } = checkPurchase(store, data, [sweater, ...basics])
  assert.equal(similar[0].piece, cardigan)
  assert.equal(similar[0].reason, 'Same type and color')
  assert.equal(similar[0].visual, 0)
  assert.equal(coverage.complete, 2)
  assert.ok(coverage.rows.every((row) => canSwap(row.idea, cardigan)))
  for (const focus of ['color', 'feature', 'both'] as const) {
    const result = decision(focus)
    assert.equal(result.verdict, 'Think twice')
    assert.equal(result.alternative, cardigan)
    assert.equal(result.covered, 2)
    assert.match(result.explanation, /type and color/)
  }
})

test('a single listed garment surfaces immediately, without borrowing reference pixels', () => {
  const stale = { ...cardigan, visual: references.cherry }
  const result = checkPurchase(store, freshData(), [stale])
  assert.equal(result.similar[0].visual, 0)
  const sparse = result.decision('color')
  // The shopper owns the same type in the same color, which needs no outfits to matter.
  assert.equal(sparse.verdict, 'Think twice')
  assert.match(sparse.explanation, /red cardigan/)
  assert.equal(sparse.covered, 0)

  const actual = { ...store, id: 'actual', photo: 'my-own-photo' }
  const withPhoto = checkPurchase(store, freshData(), [...basics, actual])
  assert.equal(withPhoto.similar[0].piece, actual)
  assert.equal(withPhoto.decision('color').verdict, 'Probably skip')
})

test('button-front basics match shop labels, respecting manual changes and different types', () => {
  const shirt = basicPiece('shirt', 'White', 'mine-5')
  const tee = basicPiece('tee', 'White', 'mine-6')
  assert.ok(hasButtons(shirt) && hasButtons(cardigan))
  assert.equal(hasButtons({ ...cardigan, buttonFront: false }), false)
  const find = { ...store, name: 'White button-down shirt', color: 'White', material: 'Cotton' }
  assert.deepEqual(
    similarTo(find, [tee, shirt]).map((m) => m.piece),
    [shirt],
  )
  const different = basicPiece('cherry', 'Yellow', 'mine-7')
  assert.equal(similarTo(store, [different])[0].reason, 'Same type, different color')
  // The illustration's default style alone cannot validate a swap.
  const open = { ...different, buttonFront: false }
  assert.equal(similarTo(store, [open])[0].comparable, false)
})

test('wishlist comparisons select personal basics and restore outfits after a photo upgrade', () => {
  const data = freshData()
  data.items.push(...basics)
  const wish = (piece: Piece): ShoppingEntry => ({ piece, status: 'wish', date: 1 })
  const { demo, count, finds } = compareWishes(data, wish(examples[0]), wish(examples[3]))
  assert.equal(demo, false)
  assert.equal(count, basics.length)
  assert.equal(finds[0].coverage.covered, 2)
  assert.equal(finds[1].coverage.uncovered, 2)
  const saved = finds[0].best!.idea
  const updated = { ...sneakers, template: undefined, photo: 'actual-shoes' }
  const after = checkPurchase(examples[0], data, [cardigan, jeans, trousers, updated])
  const restored = after.restore({ ids: saved.items.map((p) => p.id), occasion: saved.occasion })
  assert.ok(restored?.items.includes(updated))
})
