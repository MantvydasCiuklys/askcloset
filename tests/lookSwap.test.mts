import assert from 'node:assert/strict'
import test from 'node:test'
import { replacements, swapPiece } from '../src/lookSwap.ts'
import { freshData, keyFor, makeLook, partOf, type Data, type Piece } from '../src/stylist.ts'

const options = { style: 'Any style' as const, day: '2026-12-18', kept: [] }

function saved() {
  const data: Data = { ...freshData(), occasion: 'Weekend' }
  const mine = (id: string, changes?: Partial<Piece>) => ({
    ...data.items.find((p) => p.id === id)!,
    id: 'mine-' + id,
    template: id,
    ...changes,
  })
  const shirt = mine('shirt', { laundry: true })
  const shoes = mine('loafers', { laundry: true })
  const top = mine('tee', { name: 'Silk blouse', color: 'Cream' })
  const pants = mine('pants')
  const sneakers = mine('sneakers')
  const work = makeLook([shirt, pants, shoes], 'Work')
  data.items.push(shirt, pants, shoes, top, sneakers, mine('jeans'))
  data.saved = [work]
  return { data, work, top, shirt, pants, shoes, sneakers }
}

test('a saved outfit only returns to Today after the final laundry swap', () => {
  const { data, work, top, shirt, shoes, sneakers, pants } = saved()
  const original = structuredClone(data)
  const first = swapPiece(data, work, shirt, top, options)
  assert.ok(first.preview)
  assert.deepEqual(first.preview.ids, [top.id, pants.id, shoes.id])
  assert.equal(first.looks, undefined)
  const done = swapPiece(data, first.preview, shoes, sneakers, options)
  assert.ok(done.looks)
  assert.deepEqual(done.looks[0].ids, [top.id, pants.id, sneakers.id])
  assert.ok(done.looks.length > 1)
  assert.equal(done.context.occasion, 'Work')
  assert.ok(done.looks.every((l) => l.occasion === done.context.occasion))
  assert.ok(done.looks.every((l) => partOf(data.items, l).every((p) => !p.laundry && p.template)))
  assert.equal(new Set(done.looks.map(keyFor)).size, done.looks.length)
  assert.deepEqual(data, original)
})

test('a plan on a future day stays a preview after all swaps and does not change Today', () => {
  const { data, work, top, shirt, shoes, sneakers } = saved()
  const opts = { ...options, planned: '2026-12-23' }
  const first = swapPiece(data, work, shirt, top, opts)
  assert.ok(first.preview)
  const second = swapPiece(data, first.preview, shoes, sneakers, opts)
  assert.ok(second.preview)
  assert.equal(second.looks, undefined)
  assert.equal(data.occasion, 'Weekend')
  assert.deepEqual(data.plan, {})
})

test('swap choices exclude a second accessory already in this outfit and every unavailable piece', () => {
  const { data, work, top, shirt } = saved()
  const add = (id: string, laundry = false): Piece => ({
    ...top,
    category: 'Accessories',
    name: id,
    id,
    template: 'glasses',
    laundry,
  })
  const [earrings, glasses, scarf, hat] = [
    add('earrings'),
    add('glasses'),
    add('scarf'),
    add('hat', true),
  ]
  data.items.push(earrings, glasses, scarf, hat)
  const look = { ...work, ids: [...work.ids, earrings.id, glasses.id] }
  assert.deepEqual(replacements(data.items, look, earrings), [scarf])
  assert.deepEqual(replacements(data.items, look, shirt), [top])
})

test('swap choices that suit the outfit and the weather come first, and none are lost', () => {
  const { data, work, top, shirt } = saved()
  const add = (id: string, name: string, color: string): Piece => ({
    ...top,
    id,
    name,
    color,
    material: '',
    style: 'Classic',
  })
  const hoodie = { ...add('hoodie', 'Gray hoodie', 'Gray'), style: 'Sporty' as const }
  const knit = add('knit', 'Black wool sweater', 'Black')
  const oxford = add('oxford', 'White Oxford shirt', 'White')
  const items = [...data.items.filter((p) => p.id !== top.id), hoodie, knit, oxford]
  const names = (temp: number) =>
    replacements(items, work, shirt, { temp, condition: 'Cloudy' }).map((p) => p.name)
  assert.equal(names(15)[0], 'White Oxford shirt')
  assert.equal(names(15).at(-1), 'Gray hoodie')
  assert.deepEqual(names(15).sort(), ['Black wool sweater', 'Gray hoodie', 'White Oxford shirt'])
  assert.equal(names(28)[0], 'White Oxford shirt')
  // Without a forecast, the order rests on the outfit alone.
  assert.equal(replacements(items, work, shirt)[0].name, 'White Oxford shirt')
})
