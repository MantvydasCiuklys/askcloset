import { test } from 'node:test'
import assert from 'node:assert/strict'
import { basicPiece } from '../src/basics.ts'
import { checkPurchase, examples, type Idea } from '../src/purchase.ts'
import { freshData, type Piece } from '../src/stylist.ts'

const data = freshData()
const [cherry] = examples
const owned = (id: string) => data.items.find((p) => p.id === id)!
const ids = (idea: Idea) => idea.items.map((p) => p.id)
const list = (ideas: Idea[], slot: number) => ideas.map((i) => i.items[slot].id)
const shop = () => checkPurchase(cherry, data, data.items)

test('variants keep the shop item, occasion and other slots pinned and refresh the tip', () => {
  const result = shop()
  const original = result.ideas[0]
  const before = structuredClone(result.ideas)
  const rating = result.decision('color')
  assert.deepEqual(result.variants(original, 0), [])
  assert.deepEqual(result.variants(original, -1), [])
  assert.deepEqual(result.variants(original, original.items.length), [])
  assert.deepEqual(
    result.variants({ ...original, items: [examples[2], ...original.items.slice(1)] }, 1),
    [],
  )
  const next = result.variants(original, 1).find((i) => i.items[1].id === 'pants')!
  assert.equal(next.occasion, original.occasion)
  assert.deepEqual(ids(next), ['cherry', 'pants', ...ids(original).slice(2)])
  assert.match(next.tip, /tailored trousers/)
  assert.doesNotMatch(next.tip, /jeans/)
  const shoes = result.variants(next, 2).find((i) => i.items[2].id === 'loafers')!
  const bag = result.variants(shoes, 3).find((i) => i.items[3].id === 'tote')!
  assert.deepEqual(ids(bag), ['cherry', 'pants', 'loafers', 'tote', 'glasses'])
  assert.deepEqual(result.restore({ occasion: bag.occasion, ids: ids(bag) }), bag)
  assert.deepEqual(result.ideas, before)
  assert.deepEqual(result.decision('color'), rating)
  assert.equal(result.coverage.complete, before.length)
})

test('personal variants honor scoped items, duplicate images, pairwise clashes and laundry', () => {
  const tee = basicPiece('tee', 'White', 'own-top')
  const make = (color: string, id: string) => basicPiece('pants', color, id)
  const shoes = { ...basicPiece('sneakers', 'White', 'own-shoes'), color: 'Red' }
  const pants = { ...make('Gray', 'a'), photo: 'a.png', template: undefined }
  const duplicate = { ...pants, id: 'reupload' }
  const options = [
    pants,
    duplicate,
    make('Navy', 'b'),
    { ...make('Brown', 'c'), laundry: true },
    { ...make('Black', 'd'), color: 'Green' },
  ]
  const wardrobe = [...options, shoes]
  const result = checkPurchase(tee, { ...data, items: [...data.items, ...wardrobe] }, wardrobe)
  const look = { occasion: 'Work' as const, ids: [tee.id, pants.id, shoes.id] }
  const current = result.restore(look)!
  assert.deepEqual(list(result.variants(current, 1), 1), ['b'])
  const revised = result.variants(current, 1)[0]
  const change = (p: Piece) => (p.id === 'b' ? { ...p, laundry: true } : p)
  const later = checkPurchase(tee, data, wardrobe.map(change))
  assert.equal(later.restore({ ids: ids(revised), occasion: look.occasion }), undefined)
  assert.deepEqual(later.variants(current, 1), [])
})

test('the owned alternative and store garment must both work with an owned preview', () => {
  const light = basicPiece('cherry', 'Cream', 'find')
  const mine = basicPiece('cherry', 'Red', 'mine')
  const neutral = basicPiece('satin', 'Cream', 'neutral')
  const green = basicPiece('satin', 'Green', 'green')
  const navy = basicPiece('satin', 'Navy', 'navy')
  const result = checkPurchase(light, data, [mine, neutral, green, navy])
  const original = result.restore({ ids: ['find', 'neutral'], occasion: 'Work' })!
  assert.deepEqual(result.alternativesFor(original), [mine])
  const store = result.variants(original, 1)
  assert.deepEqual(list(store, 1).sort(), ['green', 'navy'])
  const changed = store.find((i) => i.items[1].id === 'green')!
  assert.deepEqual(result.alternativesFor(changed), [])
  const owned = result.variants(original, 1, mine)
  assert.deepEqual(list(owned, 1), ['navy'])
  assert.deepEqual(result.alternativesFor(owned[0]), [mine])
  assert.deepEqual(result.variants(original, 1, { ...mine, laundry: true }), [])
})

test('every supporting swap can be restored across all sample outfits', () => {
  for (const candidate of examples) {
    const result = checkPurchase(candidate, data, data.items)
    for (const idea of result.ideas) {
      for (let slot = 1; slot < idea.items.length; slot++) {
        for (const option of result.variants(idea, slot)) {
          assert.equal(option.items[0], candidate)
          assert.equal(option.items[slot].category, idea.items[slot].category)
          assert.notEqual(option.items[slot].id, idea.items[slot].id)
          assert.deepEqual(result.restore({ ids: ids(option), occasion: option.occasion }), option)
          assert.ok(result.variants(option, slot).some((i) => i.items[slot].id === idea.items[slot].id))
        }
      }
    }
  }
})
