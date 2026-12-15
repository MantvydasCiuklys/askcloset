import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  freshData,
  keyFor,
  localDate,
  occasions,
  partOf,
  recommend,
  removePieces,
  styles,
} from '../src/stylist.ts'

test('all generated combinations use available pieces exactly once', () => {
  const data = freshData()
  data.items[0].laundry = true
  for (const occasion of occasions)
    for (const style of styles) {
      const looks = recommend({ ...data, occasion }, style, undefined, 1)
      assert.equal(new Set(looks.map(keyFor)).size, 5)
      for (const l of looks) {
        const items = partOf(data.items, l)
        assert.equal(items.length, l.ids.length)
        assert.equal(items.length, new Set(items.map((p) => p.category)).size)
        assert.equal(
          items.some((p) => p.laundry),
          false,
        )
        assert.equal(l.occasion, occasion)
      }
    }
})
test('pins every garment, even with no sample garments left', () => {
  const data = freshData()
  for (const piece of data.items) {
    const looks = recommend(data, 'Any style', piece.id, 0)
    assert.ok(looks.length > 1)
    assert.ok(looks.every((l) => l.ids.includes(piece.id)))
  }
  const mine = { ...data.items[0], id: 'mine', photo: 'id' }
  assert.deepEqual(recommend({ ...data, items: [mine] }, 'Any style', 'mine', 0)[0].ids, ['mine'])
  assert.deepEqual(recommend({ ...data, items: [] }, 'Any style', undefined, 0), [])
})
test('outfits reflect conditions, occasion and preference', () => {
  const d = freshData()
  const cold = recommend(
    { ...d, weather: { temp: 2, condition: 'Rainy' } },
    'Any style',
    undefined,
    0,
  )[0]
  assert.ok(cold.ids.includes('trench'))
  assert.ok(!cold.ids.includes('suede'))
  const summer = recommend(
    { ...d, weather: { temp: 32, condition: 'Sunny' } },
    'Any style',
    undefined,
    0,
  )[0]
  assert.ok(!partOf(d.items, summer).some((p) => p.category === 'Outerwear'))
  const work = recommend({ ...d, occasion: 'Work' }, 'Classic', undefined, 0)[0]
  const evening = recommend({ ...d, occasion: 'Evening' }, 'Elegant', undefined, 0)[0]
  assert.notEqual(keyFor(work), keyFor(evening))
  assert.ok(partOf(d.items, evening).some((p) => p.style === 'Elegant'))
})
test('feedback changes the ranking and deletion cleans related state', () => {
  const data = freshData()
  const first = recommend(data, 'Any style', undefined, 0)[0]
  data.saved.push(first)
  data.plan[localDate()] = first
  data.ratings[keyFor(first)] = -1
  assert.ok(recommend(data, 'Any style', undefined, 0).every((l) => keyFor(l) !== keyFor(first)))
  const next = removePieces(data, [first.ids[0]])
  assert.equal(next.saved.length, 0)
  assert.deepEqual(next.plan, {})
  assert.deepEqual(next.ratings, {})
  assert.equal(data.items.length, next.items.length + 1)
})

test('personal suggestions stay separate from samples through laundry and explicit sample styling', () => {
  const d = freshData()
  const mine = d.items
    .filter((p) => ['knit', 'jeans', 'sneakers'].includes(p.id))
    .map((p) => ({ ...p, photo: 'user-' + p.id, id: 'my-' + p.id }))
  d.items.push(...mine)
  const ownPicks = recommend(d, 'Any style', undefined, 0)
  assert.ok(ownPicks.length)
  assert.ok(ownPicks.every((l) => l.ids.every((id) => id.startsWith('my-'))))
  const samplePicks = recommend(d, 'Any style', 'butter', 0)
  assert.ok(samplePicks.length)
  assert.ok(samplePicks.every((l) => l.ids.every((id) => !id.startsWith('my-'))))
  for (const p of mine) p.laundry = true
  assert.deepEqual(recommend(d, 'Any style', undefined, 0), [])
})
