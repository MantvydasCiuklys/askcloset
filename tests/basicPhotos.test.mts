import assert from 'node:assert/strict'
import test from 'node:test'
import { basicPiece } from '../src/basics.ts'
import { detectedLabels, matchingBasic, applyImport, photoForBasic } from '../src/basicPhotos.ts'
import { chooseReplacement, reviewBatch, togglePhoto } from '../src/batchDuplicates.ts'
import { sameTypeAndColor } from '../src/purchase.ts'
import type { Piece } from '../src/stylist.ts'

const jeans = { ...basicPiece('jeans', 'Blue', 'mine'), laundry: true, name: 'My blue jeans' }
const shot = (id: string): Piece => ({
  id,
  photo: 'data:image/png;base64,' + id,
  visual: [0.5, Number(id)],
  name: 'Blue jeans',
  category: 'Bottoms',
  color: 'Blue',
  material: 'Cotton',
  style: 'Streetwear',
})
const first = shot('1')
const rows = ['1', '2'].map((id) => ({
  capture: { piece: shot(id), original: 'src' + id },
  included: true,
}))

test('an exact match needs a single basic of the same color and type', () => {
  assert.equal(matchingBasic(first, [jeans]), jeans)
  assert.equal(matchingBasic(first, [jeans, { ...jeans, id: 'another' }]), undefined)
  assert.equal(matchingBasic({ ...first, category: 'Tops' }, [jeans]), undefined)
  assert.equal(matchingBasic({ ...first, color: 'Red' }, [jeans]), undefined)
  assert.equal(matchingBasic({ ...first, name: 'Blue trousers' }, [jeans]), undefined)
  assert.equal(matchingBasic({ ...first, name: '' }, [jeans]), undefined)
  assert.equal(matchingBasic(first, [photoForBasic(jeans, first)]), undefined)
  assert.equal(matchingBasic(first, [{ ...jeans, template: undefined }]), undefined)
})

const white = { ...basicPiece('sneakers', 'White', 'shoes'), laundry: true }
const cream: Piece = { ...shot('3'), name: 'Cream sneakers', category: 'Shoes', color: 'Cream' }

test('a cream sneaker photo can be offered for white sneakers without selecting an update', () => {
  const shots = [{ capture: { piece: cream, original: 'sneaker-photo' }, included: true }]
  const [review] = reviewBatch(shots, [white])
  assert.equal(review.match, white)
  assert.equal(review.updating, false)
  assert.equal(sameTypeAndColor(white, cream), false)
  assert.deepEqual(applyImport([white], [cream]).items, [cream, white])

  const chosen = chooseReplacement(shots, 0, white.id)
  assert.equal(reviewBatch(chosen, [white])[0].updating, true)
  const updated = photoForBasic(white, cream)
  assert.equal(updated.id, white.id)
  assert.equal(updated.photo, cream.photo)
  assert.equal(updated.name, 'White sneakers')
  assert.equal(updated.color, 'White')
  assert.equal(updated.laundry, true)
  assert.equal(cream.color, 'Cream')
  assert.equal(reviewBatch(chooseReplacement(chosen, 0, white.id), [white])[0].updating, false)
})

test('the sneaker suggestion respects exact matches, ambiguity, and existing photos', () => {
  const exact = { ...white, color: 'Cream', name: 'Cream sneakers', id: 'exact' }
  assert.equal(matchingBasic(cream, [white, exact]), exact)
  assert.equal(matchingBasic(cream, [white, exact, { ...exact, id: 'copy' }]), undefined)
  assert.equal(matchingBasic(cream, [white, { ...white, id: 'copy' }]), undefined)
  assert.equal(matchingBasic(cream, [{ ...white, photo: 'real-shoes' }]), undefined)
  const other = { ...cream, id: 'other', photo: 'real-shoes' }
  const chosen = [
    { capture: { piece: cream, original: 'sneaker-photo' }, included: true, replaceId: white.id },
  ]
  for (const color of ['White', 'Cream']) {
    const [review] = reviewBatch(chosen, [white, { ...other, color }])
    assert.equal(review.match, undefined)
    assert.equal(review.updating, false)
  }
})

test('only confirmed sneakers get the narrow cream-to-white suggestion', () => {
  assert.equal(matchingBasic({ ...cream, name: 'Cream trainers', color: ' cream ' }, [white]), white)
  assert.equal(matchingBasic({ ...cream, color: 'Beige' }, [white]), undefined)
  assert.equal(matchingBasic({ ...cream, category: 'Bags' }, [white]), undefined)
  assert.equal(
    matchingBasic({ ...cream, tagSuggestion: { name: 'Loafers', category: 'Shoes' } }, [white]),
    undefined,
  )
  for (const name of ['Cream shoes', 'Cream loafers', 'Cream running sneakers', 'Cream hiking trainers'])
    assert.equal(matchingBasic({ ...cream, name }, [white]), undefined)
  assert.equal(matchingBasic(cream, [{ ...white, name: 'White loafers' }]), undefined)
  const tee = basicPiece('tee', 'White', 'shirt')
  assert.equal(matchingBasic({ ...cream, name: 'Cream tee', category: 'Tops' }, [tee]), undefined)
})

test('an update needs explicit confirmation and can only apply to one shot at a time', () => {
  const flags = (photos: Parameters<typeof reviewBatch>[0]) =>
    reviewBatch(photos, [jeans]).map((p) => p.updating)
  assert.deepEqual(flags(rows), [false, false])
  const firstChoice = chooseReplacement(rows, 0, 'mine')
  assert.deepEqual(flags(firstChoice), [true, false])
  const changed = chooseReplacement(firstChoice, 1, 'mine')
  assert.deepEqual(flags(changed), [false, true])
  assert.deepEqual(flags(chooseReplacement(changed, 1, 'mine')), [false, false])
  const excluded = togglePhoto(changed, 1, reviewBatch(changed, [jeans])[1])
  assert.deepEqual(flags(excluded), [false, false])
  assert.deepEqual(flags(togglePhoto(excluded, 1, reviewBatch(excluded, [jeans])[1])), [false, false])
  assert.deepEqual(
    flags([{ ...changed[1], capture: { piece: { ...first, color: 'Black' }, original: 'a' } }]),
    [false],
  )
})

test('a mixed import adds new pieces and upgrades the photo without losing wardrobe identity', () => {
  const other = basicPiece('tee', 'White', 'other')
  const existing = [jeans, other]
  const replacement = photoForBasic(jeans, first)
  const incoming = shot('2')
  const { items, added } = applyImport(existing, [replacement, incoming])
  assert.equal(added, 1)
  assert.deepEqual(items, [incoming, replacement, other])
  assert.equal(items[1].id, 'mine')
  assert.equal(items[1].name, 'My blue jeans')
  assert.equal(items[1].template, undefined)
  assert.equal(items[1].material, 'Denim')
  assert.equal(items[1].laundry, true)
  assert.deepEqual(items[1].visual, first.visual)
  assert.equal(items[1].photo, first.photo)
  assert.equal(existing[0].template, 'jeans')
})

test('nicknames retain a selected type while explicit label changes take priority', () => {
  const named = { ...jeans, name: 'My favorites' }
  assert.equal(matchingBasic(first, [named]), named)
  assert.equal(matchingBasic(first, [{ ...named, name: 'My favorite shorts' }]), undefined)
})

test('photo label changes are optional, preserve nicknames and never replace the owner’s metadata', () => {
  const tee = { ...basicPiece('tee', 'White', 'mine'), material: 'Linen', laundry: true }
  const shirt: Piece = { ...shot('3'), category: 'Tops', name: 'Blue shirt', buttonFront: true }
  const updated = photoForBasic(tee, shirt)
  assert.equal(updated.name, 'White T-shirt')
  const labels = detectedLabels(tee, shirt)
  assert.deepEqual(labels, { name: shirt.name, color: 'Blue', category: 'Tops', buttonFront: true })
  const custom = { ...tee, name: 'Friday favorite' }
  const accepted = { ...photoForBasic(custom, shirt), ...detectedLabels(custom, shirt) }
  assert.equal(accepted.id, tee.id)
  assert.equal(accepted.name, custom.name)
  assert.equal(accepted.material, 'Linen')
  assert.equal(accepted.color, 'Blue')
  assert.equal(accepted.laundry, true)
  assert.equal(detectedLabels(jeans, first), undefined)
  assert.equal(detectedLabels(tee, { ...shirt, name: '' }), undefined)
})
