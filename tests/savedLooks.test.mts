import assert from 'node:assert/strict'
import test from 'node:test'
import {
  distinguishingPieces,
  inCollection,
  savedCatalog,
  savedForToday,
  searchSaved,
} from '../src/savedLooks.ts'
import { freshData, type Look, type Piece } from '../src/stylist.ts'

const samples = freshData().items
function owned(id: string): Piece {
  const part = samples.find((p) => p.id === id)!
  return { ...part, template: id, id: 'my-' + id, laundry: id === 'tee' }
}
const items = [...samples, ...['shirt', 'tee', 'pants', 'jeans', 'sneakers', 'loafers'].map(owned)]
const saved: Look[] = [
  { title: 'Sunlit denim', occasion: 'Work', ids: ['my-shirt', 'my-pants', 'my-loafers'], story: '' },
  {
    title: 'Sunlit denim',
    occasion: 'Everyday',
    ids: ['my-tee', 'my-jeans', 'my-sneakers'],
    story: '',
  },
  { title: 'L’été', occasion: 'Weekend', ids: ['tee', 'jeans', 'redbag', 'sneakers'], story: '' },
  { title: 'Long weekend', occasion: 'Travel', ids: ['jeans', 'my-tee', 'my-sneakers'], story: '' },
  { title: 'Old look', occasion: 'Weekend', ids: ['my-jeans', 'missing'], story: '' },
]
const weather = { ...freshData().weather, temp: 18, condition: 'Cloudy' as const }
const catalog = savedCatalog({ items, saved, weather })
const results = (query: string) => searchSaved(catalog, query).map((row) => row.look)

test('repeat titles get a unique item name only when title and occasion alone are ambiguous', () => {
  const first = saved[0]
  const second = { ...first, ids: ['my-shirt', 'my-pants', 'my-sneakers'] }
  const pair = savedCatalog({ items, saved: [first, second], weather }).outfits
  const detail = distinguishingPieces(pair)
  assert.equal(detail.get(pair[0].key), owned('loafers').name)
  assert.equal(detail.get(pair[1].key), owned('sneakers').name)
  assert.equal(distinguishingPieces(pair.slice(0, 1)).size, 0)
  assert.equal(distinguishingPieces(catalog.outfits).size, 0)
})

test('search finds a saved outfit by occasion, title or more than one piece, preserving save order', () => {
  assert.deepEqual(results(''), saved)
  assert.deepEqual(results(' SUNLIT   denim '), saved.slice(0, 2))
  assert.deepEqual(results('WORK pants loafer'), [saved[0]])
  assert.deepEqual(results('work jeans'), [])
  assert.deepEqual(results('everyday trainer T-shirt'), [saved[1]])
  assert.deepEqual(results('été'), [saved[2]])
  assert.deepEqual(results('lavender umbrella'), [])
})

test('only complete personal looks with every item available count as ready', () => {
  const filter = (kind: Parameters<typeof inCollection>[1]) =>
    catalog.outfits.filter((o) => inCollection(o, kind)).map((o) => o.look)
  assert.deepEqual(filter('Ready to wear'), [saved[0]])
  assert.deepEqual(filter('In laundry'), [saved[1], saved[3]])
  assert.deepEqual(filter('Sample looks'), [saved[2], saved[3]])
  assert.equal(catalog.outfits[4].missing, true)
  const clean = savedCatalog({ items: items.map((p) => ({ ...p, laundry: false })), saved, weather })
  assert.deepEqual(
    clean.outfits.filter((o) => o.ready).map((o) => o.look),
    saved.slice(0, 2),
  )
})

test('edited garments are found by stable ID without reusing stale clothing details', () => {
  const changed = savedCatalog({
    items: items.map((p) => (p.id === 'my-shirt' ? { ...p, name: 'Marine corduroy' } : p)),
    saved,
    weather,
  })
  assert.equal(searchSaved(changed, 'corduroy')[0]?.key, catalog.outfits[0].key)
  assert.equal(searchSaved(catalog, 'corduroy').length, 0)
  assert.deepEqual(
    changed.outfits[0].pieces.map((p) => p.id),
    saved[0].ids,
  )
})

test('outfits good for today are ready to wear and suit the weather', () => {
  const clean = items.map((p) => ({ ...p, laundry: false }))
  const good = (temp: number) =>
    savedCatalog({ items: clean, saved, weather: { ...weather, temp } })
      .outfits.filter((o) => inCollection(o, 'Good for today'))
      .map((o) => o.look)
  assert.deepEqual(good(18), saved.slice(0, 2))
  // A T-shirt outfit waits for a warmer day.
  assert.deepEqual(good(2), [saved[0]])
  assert.deepEqual(good(9), [saved[0]])
  assert.ok(!catalog.outfits[1].suits, 'nothing in the laundry')
})

test('Today brings back saved outfits that suit the day and were not just worn', () => {
  const clean = items.map((p) => ({ ...p, laundry: false }))
  const third: Look = { ...saved[1], occasion: 'Travel', ids: ['my-shirt', 'my-jeans', 'my-sneakers'] }
  const data = {
    ...freshData(),
    items: clean,
    weather,
    occasion: 'Everyday' as const,
    saved: [saved[0], third, saved[1]],
  }
  const picks = (changes = {}, shown?: Look) =>
    savedForToday({ ...data, ...changes }, '2027-04-10', shown).map((o) => o.look)
  assert.deepEqual(picks(), [saved[1], third, saved[0]], 'the occasion leads')
  assert.deepEqual(picks({}, saved[1]), [third, saved[0]])
  assert.deepEqual(picks({ plan: { '2027-04-10': saved[0] } }), [saved[1], third])
  const worn = [
    { ...saved[1], date: '2027-04-09' },
    { ...saved[0], date: '2027-03-20' },
  ]
  assert.deepEqual(picks({ worn }), [third, saved[0]], 'yesterday’s outfit rests')
})
