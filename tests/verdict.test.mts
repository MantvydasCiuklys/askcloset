import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshData, hasButtons, type Piece } from '../src/stylist.ts'
import { basicPiece } from '../src/basics.ts'
import { checkPurchase, examples } from '../src/purchase.ts'
import { references } from '../src/references.ts'

const data = freshData()
const owned = (id: string) => data.items.find((p) => p.id === id)!
const [cherry, bomber, , boots] = examples

test('the shopper’s reason for choosing the cardigan changes the comparison', () => {
  const { decision, ideas, canSwap } = checkPurchase(cherry, data, data.items)
  const red = decision('color')
  assert.deepEqual(
    red.options.map((o) => o.label),
    ['The red', 'The buttons', 'Both'],
  )
  assert.equal(red.verdict, 'Probably skip')
  assert.equal(red.headline, 'You can already wear all 5 looks.')
  assert.equal(red.alternative?.id, 'knit')
  const buttons = decision('feature')
  assert.equal(buttons.alternative?.id, 'butter')
  assert.equal(buttons.verdict, 'Probably skip')
  assert.match(buttons.headline, /buttons/)
  const both = decision('both')
  assert.equal(both.verdict, 'Think twice')
  assert.equal(both.alternative?.id, 'butter')
  assert.match(both.explanation, /red sweater and a yellow cardigan/)
  for (const result of [red, buttons, both]) {
    assert.equal(result.covered, 5)
    assert.ok(ideas.every((idea) => canSwap(idea, result.alternative!)))
  }
})

test('personal photos use the confirmed details and preserve corrections to predicted labels', () => {
  const store = {
    ...cherry,
    id: 'my-find',
    name: 'Pink cardigan',
    color: 'Pink',
    buttonFront: true,
    visual: references.cherry,
  }
  const items = data.items.map((p) => {
    if (p.id === 'knit') return { ...p, id: 'own-sweater', color: 'Pink', visual: references.knit }
    if (p.id === 'butter')
      return {
        ...p,
        id: 'own-cardigan',
        name: 'Blue cardigan',
        color: 'Blue',
        buttonFront: true,
        visual: references.butter,
      }
    return p
  })
  const { decision } = checkPurchase(store, data, items)
  assert.equal(decision('color').alternative?.id, 'own-sweater')
  assert.equal(decision('feature').alternative?.id, 'own-cardigan')
  assert.equal(decision('both').headline, 'Pink with buttons would be new.')
  assert.match(decision('both').explanation, /pink sweater and a blue cardigan/)
  const corrected = { ...store, name: 'Pink button-down', buttonFront: false }
  assert.equal(hasButtons(corrected), false)
  assert.equal(checkPurchase(corrected, data, items).decision('feature').options[1].label, 'The wool')
})

test('the same shirt can recreate five looks even when many pieces pair with it', () => {
  const shirt = { ...owned('shirt'), id: 'preview', visual: references.shirt }
  const result = checkPurchase(shirt, data, data.items)
  const answer = result.decision('color')
  assert.equal(answer.verdict, 'Probably skip')
  assert.equal(answer.alternative?.id, 'shirt')
  assert.equal(answer.covered, result.ideas.length)
  assert.ok(result.pairs.length > answer.covered)
  assert.match(answer.headline, /visual match/)
})

test('sparse wardrobes distinguish a missing category from no pairings', () => {
  for (const items of [[], [owned('jeans')], data.items.filter((p) => p.category !== 'Tops')]) {
    const result = checkPurchase(cherry, data, items).decision('color')
    assert.equal(result.verdict, 'Need more information')
    assert.match(result.headline, /No tops to compare/)
    assert.equal(result.covered, 0)
    assert.equal(result.alternative, undefined)
  }
  const noOutfits = checkPurchase(cherry, data, [owned('knit')]).decision('color')
  assert.equal(noOutfits.verdict, 'Need more information')
  assert.equal(noOutfits.covered, 0)
})

test('a visual duplicate in the laundry remains evidence but cannot be worn', () => {
  const jeans = { ...owned('jeans'), laundry: true }
  const candidate = { ...jeans, id: 'scan', visual: references.jeans, laundry: false }
  const result = checkPurchase(candidate, data, [jeans, owned('tee'), owned('sneakers')])
  const answer = result.decision('color')
  assert.equal(answer.verdict, 'Probably skip')
  assert.match(answer.explanation, /laundry/)
  assert.equal(answer.covered, 0)
  assert.equal(answer.alternative, undefined)
  assert.equal(result.canSwap(result.ideas[0], jeans), false)
  assert.equal(result.canSwap(result.ideas[0], owned('jeans')), false)
})

test('each replacement must pass the same checks as a fresh outfit', () => {
  const cream = { ...cherry, id: 'cream-knit', name: 'Cream cardigan', color: 'Cream' }
  const skirt = { ...owned('satin'), id: 'skirt', name: 'Green skirt', color: 'Green' }
  const butter = owned('butter')
  const wardrobe = [butter, skirt, owned('jeans'), owned('sneakers')]
  const { decision, ideas, canSwap } = checkPurchase(cream, data, wardrobe)
  const answer = decision('feature')
  assert.equal(answer.verdict, 'Think twice')
  assert.equal(answer.covered, 1)
  assert.equal(answer.alternative, butter)
  assert.deepEqual(
    answer.options.map((o) => o.label),
    ['The cream', 'The wool', 'Both'],
  )
  assert.equal(ideas.length, 2)
  for (const idea of ideas) {
    assert.equal(canSwap(idea, butter), !idea.items.includes(skirt))
    assert.equal(canSwap(idea, owned('shirt')), false) // outside this wardrobe
    assert.equal(canSwap(idea, skirt), false) // wrong category
  }
  const jacket = checkPurchase(bomber, data, data.items)
  assert.ok(jacket.ideas.every((idea) => !jacket.canSwap(idea, owned('suede'))))
  assert.equal(jacket.decision('color').verdict, 'Think twice')
})

test('an addition needs both comparison items and complete outfit evidence', () => {
  const answer = checkPurchase(boots, data, data.items).decision('both')
  assert.equal(answer.verdict, 'Great addition')
  assert.equal(answer.alternative, undefined)
  assert.equal(answer.covered, 0)
  assert.doesNotMatch(answer.headline, /new/)
  const onlyTopsAndBottoms = data.items.filter((p) => ['Tops', 'Bottoms'].includes(p.category))
  const sparse = checkPurchase(boots, data, onlyTopsAndBottoms)
  assert.ok(sparse.ideas.length > 1)
  assert.equal(sparse.decision('both').verdict, 'Need more information')
})

test('a shared type or label alone never establishes a duplicate', () => {
  const candidate = { ...owned('butter'), id: 'my-cardigan', visual: [1, 0] }
  const similar = { ...candidate, id: 'my-other-cardigan', visual: [0, 1] }
  const pieces = [similar, owned('jeans'), owned('cream'), owned('sneakers')]
  const result = checkPurchase(candidate, data, pieces).decision('color')
  assert.equal(result.verdict, 'Think twice')
  assert.doesNotMatch(result.headline + result.explanation, /duplicate|visual match|button/i)
  const unknown = { ...candidate, name: 'My find', color: '', material: '', visual: undefined }
  const sparse = checkPurchase(unknown, data, pieces).decision('color')
  assert.equal(sparse.verdict, 'Need more information')
  assert.deepEqual(sparse.options, [])
})

test('a similar piece that cannot be worn now explains why no swap was found', () => {
  const closet = [
    basicPiece('tee', 'White', 'tee'),
    basicPiece('shirt', 'Light blue', 'shirt'),
    basicPiece('jeans', 'Blue', 'jeans'),
    basicPiece('pants', 'Black', 'pants'),
    basicPiece('sneakers', 'White', 'shoes'),
  ]
  const find = basicPiece('tee', 'Navy', 'find')
  const advice = (change: Partial<Piece>) => {
    const items = closet.map((p) => (p.id === 'tee' ? { ...p, ...change } : p))
    return checkPurchase(find, freshData(), items).decision('both').explanation
  }
  assert.match(advice({ laundry: true }), /your white T-shirt\. It’s in the laundry, so/)
  assert.match(advice({ stored: true }), /your white T-shirt\. It’s put away, so/)
  assert.doesNotMatch(advice({}), /laundry|put away/)
})

test('two words for the same warm layer or sweatshirt count as the same type', () => {
  const piece = (template: string, name: string, id: string) => ({
    ...basicPiece(template, 'Navy', id),
    name,
  })
  const base = ['tee', 'jeans', 'sneakers'].map((id) => basicPiece(id, 'White', id))
  for (const [template, find, mine] of [
    ['utility', 'Navy down jacket', 'Navy puffer jacket'],
    ['knit', 'Navy sweatshirt', 'Navy hoodie'],
  ]) {
    const result = checkPurchase(piece(template, find, 'store'), data, [
      ...base,
      piece(template, mine, 'mine'),
    ])
    assert.equal(result.similar[0]?.piece.id, 'mine', find)
    assert.equal(result.decision('both').verdict, 'Think twice', find)
    // "Sweatshirt" ends like "T-shirt", but it isn't for tucking in.
    assert.ok(result.ideas.every((idea) => !/^Tuck/.test(idea.tip)))
  }
})

test('a piece you only own in other colors gives both sides', () => {
  const clothes = (
    [
      ['tee', 'White'],
      ['shirt', 'White'],
      ['jeans', 'Blue'],
      ['pants', 'Black'],
      ['sneakers', 'White'],
      ['satin', 'Black'],
    ] as const
  ).map(([template, color], i) => basicPiece(template, color, 'mine-' + i))
  const skirt = { ...basicPiece('satin', 'Black', 'find'), color: 'Green', name: 'Green midi skirt' }
  const { decision } = checkPurchase(skirt, { ...data, items: clothes }, clothes)
  const answer = decision('both')
  assert.equal(answer.headline, 'You own a skirt in black.')
  assert.match(answer.explanation, /^A green one works in \d+ outfits\. Is a second skirt worth it\?$/)
  // The same color again is nothing new.
  const same = { ...basicPiece('satin', 'Black', 'find') }
  const again = checkPurchase(same, { ...data, items: clothes }, clothes).decision('both')
  assert.doesNotMatch(again.headline, /^You own a/)
})
