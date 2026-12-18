import test from 'node:test'
import assert from 'node:assert/strict'
import { basicPiece } from '../src/basics.ts'
import { findAdvice } from '../src/findAdvice.ts'
import { shoeDifference } from '../src/footwear.ts'
import { checkPurchase, examples, sameTypeAndColor } from '../src/purchase.ts'
import { purchaseMatch } from '../src/purchaseMatch.ts'
import { freshData, type Piece } from '../src/stylist.ts'

const data = freshData()
const clothes = [
  basicPiece('tee', 'White', 'tee1'),
  basicPiece('shirt', 'Light blue', 'shirt1'),
  basicPiece('jeans', 'Blue', 'jeans1'),
  basicPiece('pants', 'Black', 'pants1'),
]
const shoes = (name: string, id: string, changes?: Partial<Piece>): Piece => ({
  ...examples[3],
  id,
  name,
  template: 'boots',
  ...changes,
})
const snow = shoes('Black waterproof snow boots', 'snow')
const heeled = shoes('Black high-heeled ankle boots', 'heels')
const winter = shoes('Black winter boots', 'winter')

test('winter shoes outrank a black heeled pair, even when a shopper chooses color', () => {
  const result = checkPurchase(snow, data, [heeled, ...clothes, winter])
  assert.equal(result.similar[0].piece, winter)
  assert.equal(result.similar[1].comparable, false)
  assert.match(result.similar[1].reason, /winter/)
  assert.ok(result.coverage.complete >= 2)
  for (const focus of ['color', 'feature', 'both'] as const) {
    const answer = result.decision(focus)
    assert.equal(answer.alternative, winter)
    assert.equal(answer.covered, result.coverage.complete)
  }
  for (const row of result.coverage.rows) {
    assert.ok(result.canSwap(row.idea, winter))
    assert.ok(!result.canSwap(row.idea, heeled))
    assert.deepEqual(row.alternatives, [winter])
  }
})

test('weather, heel and athletic differences survive a close visual match in either direction', () => {
  for (const [a, b, reason] of [
    [snow.name, heeled.name, /snow|grip/],
    ['Black rain boots', 'Chelsea boots', /wet days/],
    ['Black wellies', 'Black winter boots', /snow/],
    ['Black flat boots', 'Black heeled boots', /heel height/],
    ['Kitten-heel ankle boots', 'High heel ankle boots', /heel height/],
    ['Black trail trainers', 'Black running shoes', /tread/],
    ['Running sneakers', 'Black sneakers', /support/],
  ] as const) {
    for (const [first, second] of [
      [a, b],
      [b, a],
    ]) {
      const photo = { template: undefined, visual: [1, 0] }
      const store = shoes(first, 'store', { ...photo, photo: 'front' })
      const owned = shoes(second, 'owned', { ...photo, photo: 'other' })
      const result = checkPurchase(store, data, [...clothes, owned])
      assert.equal(result.similar[0].comparable, false, a + ' ' + b)
      assert.equal(result.coverage.covered, 0)
      assert.equal(result.decision('both').alternative, undefined)
      assert.notEqual(result.decision('color').verdict, 'Probably skip')
      assert.match(result.decision('feature').explanation, reason)
      assert.equal(purchaseMatch(store, [owned]), undefined)
      assert.ok(!sameTypeAndColor(store, owned))
    }
  }
})

test('a shared drawing is no reason to merge boots with different uses', () => {
  assert.equal(purchaseMatch(snow, [heeled]), undefined)
  assert.equal(purchaseMatch(snow, [winter]), winter)
  assert.equal(shoeDifference(snow, shoes('Insulated boots', 'own')), undefined)
  assert.equal(shoeDifference(shoes('Rain boots', 'one'), shoes('Black wellies', 'two')), undefined)
  const result = checkPurchase(snow, data, [...clothes, heeled])
  assert.equal(result.coverage.covered, 0)
  for (const focus of ['color', 'feature', 'both'] as const) {
    assert.match(result.decision(focus).explanation, /insulation/)
    assert.notEqual(result.decision(focus).verdict, 'Probably skip')
  }
})

test('a wearable reference is never reported as a confirmed leather match', () => {
  const store = shoes('Black ankle boots', 'store')
  for (const unknown of [{ material: '' }, { material: 'Leather', materialEstimated: true }]) {
    const owned = shoes('Black ankle boots', 'my', unknown)
    for (const rest of [clothes, [clothes[0], clothes[2]]]) {
      const wardrobe = [owned, ...rest]
      const result = checkPurchase(store, data, wardrobe)
      for (const focus of ['feature', 'both'] as const) {
        const decision = result.decision(focus)
        const advice = findAdvice(
          store,
          wardrobe,
          false,
          result.coverage,
          decision,
          focus,
          rest[0],
          result.similar[0],
        )
        assert.equal(advice.alternative, owned)
        assert.match(advice.headline, /material/)
        assert.match(advice.explanation, /check their label for leather/i)
        assert.doesNotMatch(advice.explanation, /both details match/i)
      }
    }
  }
})
