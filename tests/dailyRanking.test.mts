import { test } from 'node:test'
import assert from 'node:assert/strict'
import { basicCatalog, basicPiece } from '../src/basics.ts'
import {
  freshData,
  keyFor,
  occasions,
  partOf,
  recommend,
  wardrobeHint,
  type Data,
  type Look,
  type Piece,
} from '../src/stylist.ts'

const day = '2026-03-19'
const basics = basicCatalog.map((b) => basicPiece(b.template, b.color, 'my-' + b.template))
const pick = (...templates: string[]) => basics.filter((p) => templates.includes(p.template!))
const wardrobe = (items: Piece[] = basics) => ({ ...freshData(), firstDay: day, items })
const core = (data: Data, look: Look) =>
  keyFor({
    ids: partOf(data.items, look)
      .filter((p) => !['Bags', 'Accessories'].includes(p.category))
      .map((p) => p.id),
  })

test('three generations cycle through distinct clothes and shoes, even with many bags', () => {
  const bags = Array.from({ length: 50 }, (_, i) => ({
    ...pick('blackbag')[0],
    template: undefined,
    id: 'bag' + i,
    photo: 'bag' + i,
  }))
  const data = wardrobe([...basics, ...bags])
  const original = JSON.stringify(data)
  for (const occasion of occasions) {
    const select = (round: number) =>
      recommend({ ...data, occasion }, 'Any style', undefined, round, day)
    const result = [0, 1, 2].flatMap(select)
    assert.equal(result.length, 15)
    assert.equal(new Set(result.map((l) => core(data, l))).size, 15)
    assert.deepEqual(select(1), result.slice(5, 10))
  }
  assert.equal(JSON.stringify(data), original)
})

test('small closets rotate every available lead before cycling and collapse duplicate uploads', () => {
  const base = pick('tee', 'jeans', 'sneakers', 'blackbag', 'tote', 'redbag', 'hoops')
  const uploaded = {
    ...pick('shirt')[0],
    id: 'own1',
    template: undefined,
    photo: 'photo1',
    visual: [1, 3, 7],
  }
  const duplicate = { ...uploaded, id: 'own2', photo: 'photo2' }
  const data = wardrobe([...base, uploaded, duplicate])
  const first = (round: number) => recommend(data, 'Any style', undefined, round, day)
  assert.equal(first(0).length, 2)
  assert.notEqual(core(data, first(0)[0]), core(data, first(1)[0]))
  assert.deepEqual(first(2), first(0))
  assert.ok(recommend(data, 'Any style', duplicate.id, 0, day)[0].ids.includes(duplicate.id))
  const locked = recommend(data, 'Any style', undefined, 0, day, ['my-tee', 'my-jeans', 'my-sneakers'])
  assert.ok(locked.length > 1)
  assert.ok(
    locked.every((look) => ['my-tee', 'my-jeans', 'my-sneakers'].every((id) => look.ids.includes(id))),
  )
})

test('pins and keeps are hard constraints with explicit demo scope and no mixing', () => {
  const data = wardrobe([...freshData().items, ...basics])
  const required = ['my-tee', 'my-jeans']
  const result = recommend(data, 'Classic', 'my-boots', 2, day, [...required, 'my-boots'])
  assert.ok(result.length > 0)
  for (const l of result) {
    assert.ok([...required, 'my-boots'].every((id) => l.ids.includes(id)))
    assert.ok(l.ids.every((id) => id.startsWith('my-')))
  }
  const demo = recommend(data, 'Any style', undefined, 0, day, ['shirt', 'loafers'])
  assert.ok(demo.length > 0)
  assert.ok(
    demo.every(
      (l) =>
        l.ids.includes('shirt') &&
        l.ids.includes('loafers') &&
        !l.ids.some((id) => id.startsWith('my-')),
    ),
  )
  for (const impossible of [
    ['my-tee', 'my-shirt'],
    ['my-dress', 'my-tee'],
    ['my-dress', 'my-pants'],
    ['my-jeans', 'loafers'],
    ['missing'],
    ['suede', 'tee'],
    ['suede', 'dress'],
  ])
    assert.deepEqual(recommend(data, 'Any style', undefined, 0, day, impossible), [])
  const laundry = {
    ...data,
    items: data.items.map((p) => (p.id === 'my-tee' ? { ...p, laundry: true } : p)),
  }
  assert.deepEqual(recommend(laundry, 'Any style', 'my-jeans', 0, day, ['my-tee']), [])
})

test('weather changes the pool and layer choice, while a kept garment wins', () => {
  const summer: Data = { ...wardrobe(), weather: { temp: 31, condition: 'Sunny' } }
  const winter: Data = { ...wardrobe(), weather: { temp: 2, condition: 'Rainy' } }
  for (const l of recommend(summer, 'Any style', undefined, 0, day)) {
    assert.ok(!partOf(summer.items, l).some((p) => p.category === 'Outerwear'))
    assert.ok(!l.ids.includes('my-knit') && !l.ids.includes('my-cherry'))
  }
  const rain = recommend(winter, 'Any style', undefined, 0, day)
  assert.ok(rain[0].ids.includes('my-trench') && rain[0].ids.includes('my-boots'))
  for (const l of rain) {
    assert.ok(!l.ids.some((id) => ['my-tee', 'my-glasses', 'my-heels'].includes(id)))
    assert.ok(partOf(winter.items, l).some((p) => p.category === 'Outerwear'))
    assert.match(l.story, /wet pavement|puddles/)
  }
  assert.ok(
    recommend(summer, 'Any style', undefined, 0, day, ['my-trench'])[0].ids.includes('my-trench'),
  )
})

test('an available dress and shoes come before incomplete separates', () => {
  const data = wardrobe(pick('shirt', 'dress', 'boots', 'sneakers', 'loafers', 'blackbag'))
  const looks = recommend(data, 'Classic', undefined, 0, day)
  assert.ok(looks.length > 0)
  for (const look of looks) {
    assert.ok(look.ids.includes('my-dress') && !look.ids.includes('my-shirt'))
    assert.ok(partOf(data.items, look).some((p) => p.category === 'Shoes'))
  }
  assert.equal(wardrobeHint(data.items), undefined)
  assert.match(wardrobeHint(data.items, ['my-shirt'])!, /bottoms/)
  const locked = recommend(data, 'Classic', 'my-shirt', 0, day)
  assert.ok(locked[0].ids.includes('my-shirt') && !locked[0].ids.includes('my-dress'))
})

test('the ranking respects a color constraint and learns a different top from feedback', () => {
  const jeans = pick('jeans', 'sneakers')
  const tops = ['Black', 'White', 'Navy'].map((color) => basicPiece('tee', color, color))
  const data = wardrobe([...jeans, ...tops])
  const suggest = () => recommend(data, 'Any style', undefined, 0, day)
  const before = suggest()
  const liked = before.at(-1)!
  data.saved.push(liked)
  data.ratings[keyFor(liked)] = 1
  assert.equal(keyFor(suggest()[0]), keyFor(liked))
  data.ratings[keyFor(liked)] = -1
  assert.ok(suggest().every((l) => keyFor(l) !== keyFor(liked)))
  const extra = basicPiece('satin', 'Green', 'green')
  const colorful = wardrobe([...tops, basicPiece('tee', 'Red', 'red'), extra, ...pick('sneakers')])
  const coordinated = recommend(colorful, 'Any style', extra.id, 0, day)
  assert.ok(!coordinated[0].ids.includes('red'))
  assert.ok(recommend(colorful, 'Any style', extra.id, 0, day, ['red'])[0].ids.includes('red'))
})

test('a pinned item survives a large wardrobe and the apparel remains on occasion', () => {
  const many = Array.from({ length: 350 }, (_, i) => ({
    ...pick('jeans')[0],
    template: undefined,
    photo: 'p' + i,
    id: 'p' + i,
  }))
  const data = wardrobe([...many, ...basics])
  const locked = recommend(data, 'Minimal', undefined, 0, day, ['p349', 'my-shirt'])
  assert.ok(
    locked.length > 0 && locked.every((l) => l.ids.includes('p349') && l.ids.includes('my-shirt')),
  )
  const work = recommend({ ...data, occasion: 'Work' }, 'Classic', undefined, 0, day)
  const evening = recommend({ ...data, occasion: 'Evening' }, 'Elegant', undefined, 0, day)
  assert.ok(work[0].ids.includes('my-loafers'))
  assert.ok(evening[0].ids.includes('my-heels'))
  assert.ok(!evening.some((l) => l.ids.includes('my-glasses')))
  assert.notEqual(keyFor(work[0]), keyFor(evening[0]))
})

test('disliking a look excludes cosmetic variations unless the wardrobe has no other base', () => {
  const data = wardrobe(pick('tee', 'jeans', 'sneakers', 'loafers', 'blackbag', 'tote', 'redbag'))
  const pickLooks = () => recommend(data, 'Any style', undefined, 0, day)
  const first = pickLooks()[0]
  data.ratings[keyFor(first)] = -1
  const rest = pickLooks()
  assert.ok(rest.length)
  assert.ok(rest.every((l) => core(data, l) !== core(data, first)))
  data.items = data.items.filter((p) => p.category !== 'Shoes' || first.ids.includes(p.id))
  const fallback = pickLooks()
  assert.ok(fallback.length)
  assert.ok(fallback.every((l) => keyFor(l) !== keyFor(first)))
})
