import test from 'node:test'
import assert from 'node:assert/strict'
import { features, photoShade, visualMatch } from '../src/appearance.ts'
import { basicPiece } from '../src/basics.ts'
import { describeSwap, findAdvice } from '../src/findAdvice.ts'
import { reviewWish } from '../src/journal.ts'
import { checkPurchase, examples, sameColor, sameType, similarTo } from '../src/purchase.ts'
import { freshData, type Piece } from '../src/stylist.ts'

const data = freshData()
const [, , bag, boots] = examples
const tee = basicPiece('tee', 'White', 'my-tee')
const jeans = basicPiece('jeans', 'Blue', 'my-jeans')
const trousers = basicPiece('pants', 'Black', 'my-pants')
const shoes = basicPiece('sneakers', 'White', 'my-shoes')
const dress = basicPiece('dress', 'Black', 'my-dress')
const closet = [jeans, trousers, shoes]
const store: Piece = {
  ...tee,
  template: undefined,
  id: 'store',
  photo: 'store-photo',
  visual: [1, 0],
}
const duplicate: Piece = { ...store, id: 'copy', photo: 'home', laundry: true }

function advice(candidate: Piece, items: Piece[]) {
  const result = checkPurchase(candidate, data, items)
  return findAdvice(
    candidate,
    items,
    false,
    result.coverage,
    result.decision('color'),
    'color',
    result.pairs[0]?.piece,
    result.similar[0],
  )
}

// A synthetic two-tone descriptor lets these tests exercise illumination,
// profile conflicts and the back of a scan without storing a person's photos.
function profile(tone: number, sign = 1) {
  const bytes = Buffer.alloc(137, sign)
  bytes.fill(tone, 128)
  return 'v1.' + bytes.toString('base64')
}

test('invalid saved vectors never provide duplicate evidence, even after an edit', () => {
  const visual = [1, 2, 0]
  assert.equal(features({ ...store, visual }), visual)
  for (const bad of [[], [0, 0], [1, NaN], [Infinity, 2], [1, , 2] as number[]]) {
    assert.equal(features({ ...store, visual: bad }), undefined)
  }
  visual[1] = NaN
  assert.equal(features({ ...store, visual }), undefined)
  const overflow = { ...store, visual: [Number.MAX_VALUE, Number.MAX_VALUE] }
  assert.equal(visualMatch(overflow, { ...overflow, photo: 'other' }).similarity, 0)
})

test('shopping copy uses natural possessives and plurals without renaming the garment', () => {
  const mine = { ...shoes, photo: 'shoe', visual: [1, 0], name: 'My white sneakers' }
  const find = { ...mine, id: 'preview', name: 'White sneakers', photo: 'new' }
  const result = advice(find, [mine, tee, jeans])
  assert.match(result.explanation, /Compare them with your white sneakers/)
  assert.match(describeSwap(find, mine, false), /Try your white sneakers/)
  assert.equal(mine.name, 'My white sneakers')
})

test('a duplicate in the wash can be worth waiting for without being a usable swap', () => {
  const items = [duplicate, ...closet]
  const result = checkPurchase(store, data, items)
  const decision = result.decision('color')
  assert.equal(decision.verdict, 'Probably skip')
  assert.equal(decision.alternative, undefined)
  assert.equal(result.coverage.covered, 0)
  assert.ok(result.ideas.every((i) => !result.canSwap(i, duplicate)))
  const review = reviewWish({ ...data, items }, { piece: store, date: 1, status: 'wish' })
  assert.equal(review.verdict, decision.verdict)
  assert.match(review.reason, /laundry/)
  assert.doesNotMatch(review.reason, /no similar/)
  // A resemblance with no complete look, or with a conflicting tag, is not enough.
  assert.equal(advice(store, [duplicate, jeans]).verdict, 'Think twice')
  assert.equal(advice(store, [{ ...duplicate, color: 'Pink' }, ...closet]).verdict, 'Think twice')
})

test('a photo warning cannot hide the available substitute in the displayed outfit', () => {
  for (const item of [duplicate, { ...duplicate, category: 'Bags' as const, laundry: false }]) {
    const result = checkPurchase(store, data, [item, tee, ...closet])
    const choice = result.decision('color')
    assert.equal(choice.alternative, tee)
    assert.equal(choice.covered, 2)
    assert.match(choice.explanation, item.laundry ? /laundry/ : /labels/)
    assert.ok(
      result.coverage.rows.every((row) => row.alternatives.length === 1 && row.alternatives[0] === tee),
    )
  }
})

test('matching photo features cannot erase explicit differences in print, sleeves or cut', () => {
  for (const [piece, first, second, difference] of [
    [tee, 'Striped tee', 'Floral tee', 'print'],
    [tee, 'Solid T-shirt', 'Polka-dot T-shirt', 'print'],
    [tee, 'Short sleeve tee', 'Long-sleeved tee', 'cut'],
    [jeans, 'Wide-leg jeans', 'Skinny jeans', 'cut'],
    [boots, 'Ankle boots', 'Knee-high boots', 'cut'],
    [dress, 'Midi dress', 'Mini dress', 'cut'],
  ] as const) {
    const find = { ...store, category: piece.category, name: first }
    const mine = { ...find, id: 'other', name: second, photo: 'other' }
    const checked = checkPurchase(
      find,
      data,
      [mine, tee, ...closet].filter((p) => p === mine || p.category !== find.category),
    )
    assert.equal(checked.similar[0].reason, 'Same type, different ' + difference)
    assert.equal(checked.coverage.covered, 0)
    assert.equal(checked.decision('color').verdict, 'Think twice')
    assert.match(checked.decision('color').explanation, new RegExp(difference))
  }
  const pattern = { ...store, name: 'Striped tee' }
  assert.equal(similarTo(pattern, [tee])[0].comparable, true)
})

test('the front and actual photo shades matter even for near-identical profiles', () => {
  const find = { ...store, appearance: profile(130) }
  const darker = { ...duplicate, laundry: false, appearance: profile(90) }
  assert.ok(visualMatch(find, darker).similarity >= 0.98)
  const light = advice(find, [darker, ...closet])
  assert.equal(light.verdict, 'Think twice')
  assert.match(light.explanation, /lighter/)
  assert.equal(photoShade({ ...find, name: 'Gingham shirt' }), undefined)
  const front = profile(130, -1)
  const rear = { ...darker, appearance: front, scanAppearance: { front, back: find.appearance } }
  assert.equal(visualMatch(find, rear).back, true)
  const result = advice(find, [rear, ...closet])
  assert.equal(result.verdict, 'Think twice')
  assert.match(result.explanation, /front/)

  const dim = { ...darker, appearance: profile(30) }
  assert.ok(visualMatch(find, dim).similarity < 0.98)
  const both = checkPurchase(find, data, [dim, ...closet]).decision('both')
  assert.equal(both.verdict, 'Think twice')
  assert.match(both.explanation, /daylight/)
  assert.doesNotMatch(both.explanation, /Both details match/)
})

test('a functional type and color match outranks a similar photo of a different shoe', () => {
  const find = { ...boots, photo: 'store', appearance: profile(150) }
  const lookalike = { ...shoes, color: 'Black', photo: 'shoe', appearance: profile(40) }
  const mine = basicPiece('boots', 'Black', 'owned')
  const result = similarTo(find, [lookalike, mine])
  assert.ok(result[1].visual > 0.9 && result[1].visual < 0.98)
  assert.equal(result[1].comparable, false)
  assert.equal(result[0].piece, mine)
})

test('a shopper can prioritize a visible print instead of a guessed fabric or generic style', () => {
  const stripe = { ...store, name: 'White striped T-shirt', material: 'Cotton', materialEstimated: true }
  const breton = { ...basicPiece('tee', 'Navy', 'mine'), name: 'Breton tee' }
  const result = checkPurchase(stripe, data, [breton, tee, ...closet])
  const choice = result.decision('feature')
  assert.equal(choice.options[1].label, 'The print')
  assert.equal(choice.alternative, breton)
  assert.equal(choice.covered, 2)
  assert.match(choice.explanation, /prints/)
  assert.match(describeSwap(stripe, breton, false, 'feature'), /prints/)
  assert.equal(result.decision('color').alternative, tee)
  assert.equal(result.decision('both').fallbackSwap, true)
  const tagged = { ...stripe, materialEstimated: false }
  assert.equal(checkPurchase(tagged, data, closet).decision('feature').options[1].label, 'The cotton')
})

test('pairing guidance uses the pinned top and skirt, ignoring an incompatible shoe and unrelated dress', () => {
  const skirt = basicPiece('satin', 'Green', 'skirt')
  const red = { ...shoes, color: 'Red', name: 'Red sneakers' }
  const items = [skirt, red, dress]
  const start = advice(store, items)
  assert.equal(start.pick?.category, 'Shoes')
  assert.match(start.explanation, /shoes/)
  const waiting = advice(store, [...items, { ...shoes, id: 'in-wash', laundry: true }])
  assert.equal(waiting.pick, undefined)
  assert.match(waiting.explanation, /laundry/)
})

test('the leading pairings match the first outfit when it uses a dress instead of separates', () => {
  const result = checkPurchase(boots, { ...data, occasion: 'Evening' }, [dress, tee, jeans, bag, shoes])
  assert.ok(result.ideas[0].items.includes(dress))
  assert.deepEqual(
    result.pairs.slice(0, 2).map((p) => p.piece),
    [dress, bag],
  )
})

test('a large run of high-ranked shirts cannot hide the only wearable combination', () => {
  const red = Array.from({ length: 15 }, (_, i) => ({
    ...store,
    visual: undefined,
    color: 'Red',
    style: 'Casual' as const,
    id: 'red' + i,
    photo: 'shirt' + i,
    name: 'Red tee ' + i,
  }))
  const blue = { ...store, name: 'Blue shirt', color: 'Blue', style: 'Any style' as const }
  const skirt = basicPiece('satin', 'Green', 'skirt')
  const result = checkPurchase(bag, data, [...red, blue, skirt, shoes])
  assert.equal(result.coverage.complete, 1)
  assert.deepEqual(result.ideas[0].items, [bag, blue, skirt, shoes])
})

test('the first layer and shoes adapt to cold weather without hiding other pieces', () => {
  const coat = { ...basicPiece('utility', 'Black', 'warm'), name: 'Winter puffer jacket' }
  const blazer = basicPiece('blazer', 'Black', 'blazer')
  const winter = { ...boots, name: 'Winter boots' }
  const result = checkPurchase(bag, { ...data, weather: { temp: -6, condition: 'Snowy' } }, [
    tee,
    trousers,
    shoes,
    winter,
    blazer,
    coat,
  ])
  assert.ok(result.ideas[0].items.includes(winter))
  assert.ok(result.ideas[0].items.includes(coat))
  assert.ok(result.pairs.some(({ piece }) => piece === shoes))
})

test('known aliases are comparable and ambiguous colors do not produce a color match', () => {
  const named = (color: string) => ({ ...tee, color })
  assert.ok(sameColor(named('Light‑blue'), named('light blue')))
  assert.ok(sameColor(named('Navy blue'), named('Navy')))
  assert.ok(sameColor(named('Olive green'), named('Olive')))
  for (const name of ['', 'Mixed', 'Multicolored', 'Multi-colour', 'Unknown'])
    assert.ok(!sameColor(named(name), named(name)))
  assert.ok(sameType(tee, { ...store, name: 'White tee shirt' }))
  assert.ok(!sameType(jeans, { ...jeans, name: 'Jean shorts' }))
  assert.ok(!sameType(boots, { ...boots, name: 'Bootcut trousers', category: 'Bottoms' }))
})

test('restoring and replacing slots reject invalid outfits and duplicate photos', () => {
  const pants = { ...trousers, photo: 'trouser-photo' }
  const other = { ...pants, id: 'repeat' }
  const checked = checkPurchase(store, data, [tee, jeans, pants, other, shoes])
  const original = checked.restore({ ids: [store.id, jeans.id, shoes.id], occasion: 'Work' })!
  assert.deepEqual(
    checked.variants(original, 1).map((i) => i.items[1]),
    [pants],
  )
  assert.ok(!checked.canSwap({ ...original, items: [store, jeans, jeans, shoes] }, tee))
})

test('unverified fabrics and repeated labels do not imply two distinct buying opportunities', () => {
  const first = { ...jeans, template: undefined, photo: 'one', materialEstimated: true }
  const second = { ...first, id: 'second', photo: 'two' }
  const result = checkPurchase(boots, data, [tee, first, second, shoes])
  assert.equal(result.coverage.complete, 1)
  assert.equal(result.decision('color').verdict, 'Need more information')
})

test('one outfit answers the shopping question without guessing a purchase verdict', () => {
  const cardigan = { ...examples[0], id: 'shop', photo: 'photo', buttonFront: true }
  const sweater = basicPiece('knit', 'Red', 'sweater')
  const result = advice(cardigan, [sweater, jeans, shoes])
  assert.equal(result.covered, 1)
  assert.equal(result.verdict, 'Need more information')
  assert.equal(result.headline, 'You have a similar knit.')
  assert.match(result.explanation, /your red sweater with your blue jeans and white sneakers/i)
  assert.match(result.explanation, /open over a tee/)
  const plain = advice({ ...cardigan, buttonFront: false }, [sweater, jeans, shoes])
  assert.doesNotMatch(plain.explanation, /open over a tee/)
  const dirty = advice(cardigan, [{ ...sweater, laundry: true }, jeans, shoes])
  assert.match(dirty.headline, /laundry/)
  assert.equal(dirty.covered, 0)
  const incomplete = advice(cardigan, [sweater, jeans])
  assert.equal(incomplete.covered, 0)
  assert.doesNotMatch(incomplete.explanation, /sneakers/)
})

test('owned bottoms that clash with a find are not described as missing', () => {
  const blazer = basicPiece('blazer', 'Gray', 'store')
  const leggings = { ...trousers, name: 'Black leggings', id: 'leggings' }
  const sporty = advice(blazer, [tee, leggings, shoes])
  assert.match(sporty.explanation, /bottoms you added don’t suit the gray blazer/)
  assert.equal(sporty.pick?.category, 'Bottoms')
  assert.equal(advice(blazer, [tee, shoes]).explanation, 'Add bottoms to complete a look.')
})
