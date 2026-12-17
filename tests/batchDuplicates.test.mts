import assert from 'node:assert/strict'
import test from 'node:test'
import { reviewBatch, togglePhoto } from '../src/batchDuplicates.ts'
import type { Piece } from '../src/stylist.ts'
import type { BatchPhoto } from '../src/capture.ts'

const uri = (data: string) => 'data:image/png;base64,' + data
function shirt(id: string, visual?: number[]): Piece {
  return {
    id,
    photo: uri(id),
    name: 'Oxford shirt',
    category: 'Tops',
    color: 'Blue',
    style: 'Classic',
    material: 'Cotton',
    visual,
  }
}
function row(id: string, visual?: number[]): BatchPhoto {
  return { capture: { piece: shirt(id, visual), original: uri('source' + id) }, included: true }
}

test('only exact images or complete feature vectors count as repeats', () => {
  const rows = [
    row('a', [1, 23]),
    row('a', [1, 24]),
    row('b', [1, 23]),
    row('c', [12, 3]),
    row('d', [1, 23, 0]),
    row('e', [1, 22.999]),
  ]
  const reviewed = reviewBatch(rows, [])
  assert.deepEqual(
    reviewed.map((r) => r.included),
    [true, false, false, true, true, true],
  )
  assert.equal(reviewed[1].duplicate, 'item 1')
  assert.equal(reviewed[2].duplicate, 'item 1')
  assert.ok(rows.every((r) => r.included))
})

test('owned photos match by visual vector, cached content, or data URI without cross-matching similar items', () => {
  const owned = [
    { ...shirt('myshirt', [42, 5]), photo: 'saved-id' },
    { ...shirt('old-shirt'), photo: 'old-id' },
    shirt('third'),
  ]
  const photos = [row('different', [42, 5]), row('unindexed'), row('third'), row('another', [42, 6])]
  const results = reviewBatch(photos, owned, (id) => (id === 'old-id' ? uri('unindexed') : undefined))
  assert.deepEqual(
    results.map((r) => r.included),
    [false, false, false, true],
  )
  assert.equal(results[0].duplicate, 'Oxford shirt in your wardrobe')
  assert.equal(results[1].duplicate, 'Oxford shirt in your wardrobe')
})

test('empty image data, unknown analyses, and missing features never match each other', () => {
  const rows = [row('a', []), row('b', []), row('c'), row('d', [NaN])]
  for (const entry of rows) {
    entry.capture!.original = ''
    entry.capture!.piece.photo = uri('')
  }
  const invalid = row('fallback')
  invalid.capture!.piece.name = ''
  const reviewed = reviewBatch([...rows, invalid, { included: false }], [])
  assert.ok(reviewed.every((r) => !r.duplicate))
  assert.deepEqual(
    reviewed.map((r) => r.included),
    [true, true, true, true, false, false],
  )
})

test('explicit inclusion survives detail edits, unchecking another photo, and re-review', () => {
  let photos = [row('a'), row('a'), row('other')]
  let reviewed = reviewBatch(photos, [])
  photos = togglePhoto(photos, 1, reviewed[1])
  reviewed = reviewBatch(photos, [])
  photos = togglePhoto(photos, 2, reviewed[2])
  const shot = photos[1].capture!
  photos[1] = { capture: { ...shot, piece: { ...shot.piece, name: 'Another Oxford' } }, included: true }
  reviewed = reviewBatch(photos, [])
  assert.deepEqual(
    reviewed.map((r) => r.included),
    [true, true, false],
  )
  assert.equal(reviewed[1].capture!.piece.name, 'Another Oxford')
  assert.ok(!('acceptedDuplicate' in reviewed[1].capture!.piece))
  photos = togglePhoto(photos, 1, reviewed[1])
  assert.deepEqual(
    reviewBatch(photos, []).map((r) => r.included),
    [true, false, false],
  )
})

test('a different crop of the same original is eligible and reviewed on its own merits', () => {
  const photos = [row('same', [1, 2]), row('same', [1, 2])]
  assert.equal(reviewBatch(photos, [])[1].included, false)
  const shot = photos[1].capture!
  shot.crop = { image: uri('othercrop'), bounds: { left: 0.5, top: 0, right: 1, bottom: 1 } }
  shot.piece = shirt('crop', [3, 4])
  assert.equal(reviewBatch(photos, [])[1].included, true)
  assert.equal(reviewBatch(photos, [shirt('owned', [3, 4])])[1].included, false)
})

test('similarity alone keeps both photos selected and offers a comparison', () => {
  const owned = { ...shirt('washed', [1, 2, 3]), photo: 'not-cached', laundry: true }
  const photos = [row('close', [2, 4, 6])]
  const [result] = reviewBatch(photos, [owned])
  assert.equal(result.duplicate, undefined)
  assert.equal(result.included, true)
  assert.equal(result.similar?.piece, owned)
  assert.equal(result.review, true)
  const [kept] = reviewBatch(togglePhoto(photos, 0, result, true), [owned])
  assert.equal(kept.included, true)
  assert.equal(kept.review, false)
})

test('different detailed profiles, zero vectors and invalid values are never exact signatures', () => {
  const a = row('a', [5, 1])
  const b = row('b', [5, 1])
  a.capture!.piece.appearance = 'first'
  b.capture!.piece.appearance = 'second'
  const other = [row('c', [0, 0]), row('d', [0, 0]), row('e', [Infinity]), row('f', [Infinity])]
  const results = reviewBatch([a, b, ...other], [])
  assert.ok(results.every((r) => r.included && !r.duplicate))
})

test('the first signature survives reloads without requesting or caching pictures', () => {
  const owned = { ...shirt('old', [2, 3]), photo: 'private-photo', name: 'My shirt' }
  const photos = [row('new', [2, 3])]
  const [review] = reviewBatch(photos, [owned])
  assert.equal(review.included, false)
  assert.equal(review.duplicate, 'My shirt in your wardrobe')
  const [accepted] = reviewBatch(togglePhoto(photos, 0, review), [owned])
  assert.equal(accepted.included, true)
})
