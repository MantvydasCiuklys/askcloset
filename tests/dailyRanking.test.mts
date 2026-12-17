import { test } from 'node:test'
import assert from 'node:assert/strict'
import { basicCatalog, basicPiece } from '../src/basics.ts'
import { planWeek } from '../src/weekPlan.ts'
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

test('a disliked outfit cannot return through a second upload of the same top', () => {
  const first: Piece = {
    ...pick('tee')[0],
    id: 'one',
    template: undefined,
    photo: 'one.png',
    visual: [1, 2, 3],
  }
  const copy = { ...first, id: 'two', photo: 'two.png' }
  const data = wardrobe([...pick('jeans', 'sneakers', 'shirt', 'blackbag', 'tote'), first, copy])
  const suggest = () => recommend(data, 'Any style', undefined, 0, day)
  const disliked = suggest().find((l) => !l.ids.includes('my-shirt'))!
  assert.ok(disliked)
  data.ratings[keyFor(disliked)] = -1
  const alternatives = suggest()
  assert.ok(alternatives.length && alternatives.every((l) => l.ids.includes('my-shirt')))
  // A different confirmed shade is a different garment, even for the same image.
  const other = disliked.ids.includes(first.id) ? copy : first
  other.color = 'Navy'
  assert.ok(suggest().some((l) => l.ids.includes(other.id)))
})

test('different photos with identical labels stay available without dominating a large closet', () => {
  const photos = Array.from({ length: 55 }, (_, i) => ({
    ...basics[i % basics.length],
    id: 'p' + i,
    photo: 'p' + i,
    template: undefined,
    visual: [5, i],
  }))
  const data = wardrobe(photos)
  const looks = recommend(data, 'Any style', undefined, 0, day)
  const outfits = looks.map((look) =>
    partOf(data.items, look)
      .filter((p) => ['Tops', 'Bottoms', 'Dresses'].includes(p.category))
      .map((p) => p.name)
      .join('|'),
  )
  assert.ok(new Set(outfits).size >= 4)
  const shirts = photos.filter((p) => p.name === 'White T-shirt')
  const pin = shirts[1].id
  assert.ok(recommend(data, 'Any style', pin, 0, day).every((look) => look.ids.includes(pin)))
  const small = wardrobe([...shirts, ...pick('jeans', 'sneakers')])
  const options = recommend(small, 'Any style', undefined, 0, day)
  assert.ok(shirts.every((shirt) => options.some((look) => look.ids.includes(shirt.id))))
})

test('a lock is considered before capping a large pool of otherwise good matches', () => {
  const red = basicPiece('tee', 'Red', 'red')
  const greens = Array.from({ length: 60 }, (_, i) => ({
    ...basicPiece('satin', 'Green', 'green' + i),
    template: undefined,
    photo: 'skirt' + i,
  }))
  const data: Data = {
    ...wardrobe([red, ...greens, ...pick('sneakers', 'pants')]),
    occasion: 'Evening',
  }
  const looks = recommend(data, 'Elegant', red.id, 0, day)
  assert.ok(looks.length && looks[0].ids.includes('my-pants'))
  const both = recommend(data, 'Elegant', red.id, 0, day, [greens[59].id])
  assert.ok(both.length && both.every((l) => l.ids.includes(red.id) && l.ids.includes(greens[59].id)))
})

test('a travel wardrobe favors walkable shoes unless heels are kept or are the only option', () => {
  const data: Data = {
    ...wardrobe(pick('shirt', 'knit', 'tee', 'dress', 'pants', 'sneakers', 'heels')),
    occasion: 'Travel',
  }
  const suggest = (fixed?: string) => recommend(data, 'Elegant', fixed, 0, day)
  const travel = suggest()
  assert.ok(travel.length && travel.every((l) => l.ids.includes('my-sneakers')))
  assert.ok(suggest('my-heels')[0].ids.includes('my-heels'))
  data.items.find((p) => p.id === 'my-sneakers')!.laundry = true
  assert.ok(suggest()[0].ids.includes('my-heels'))
})

test('recently worn tops rotate without penalizing a lock or a future entry', () => {
  const tops = ['White', 'Black'].map((color) => basicPiece('tee', color, color))
  const data = wardrobe([...pick('jeans', 'sneakers'), ...tops])
  const lead = (pin?: string) => recommend(data, 'Any style', pin, 0, day)[0]
  const first = lead()
  const id = first.ids.find((id) => tops.some((p) => p.id === id))!
  const worn = { ids: first.ids, occasion: first.occasion, date: '2026-03-18' }
  data.worn = [worn]
  assert.ok(!lead().ids.includes(id))
  assert.ok(lead(id).ids.includes(id))
  data.worn = [{ ...worn, date: '2026-03-20' }]
  assert.deepEqual(lead(), first)
})

test('a duplicate photo cannot reset the last day a shirt was worn', () => {
  const white = {
    ...pick('tee')[0],
    id: 'white',
    template: undefined,
    photo: 'a.png',
    visual: [1, 2, 3],
  }
  const other = { ...white, id: 'white-copy', photo: 'b.png' }
  const top = basicPiece('tee', 'Black', 'black')
  const data = wardrobe([...pick('jeans', 'sneakers'), white, other, top])
  data.worn = [{ date: '2026-03-10', ids: [white.id], occasion: 'Everyday' }]
  const lead = (pin?: string) => recommend(data, 'Any style', pin, 0, '2026-03-11')[0]
  assert.ok(lead().ids.includes(top.id))
  assert.ok(lead(other.id).ids.includes(other.id))
})

test('a travel week respects booked days, laundry and day-specific weather', () => {
  const data = wardrobe()
  const booked = {
    ids: ['my-shirt', 'my-pants', 'my-loafers'],
    occasion: 'Work' as const,
    title: 'Meeting',
    story: 'Already planned',
  }
  data.plan[day] = booked
  data.items.find((p) => p.id === 'my-heels')!.laundry = true
  const before = structuredClone(data)
  const week = planWeek(
    data,
    [
      { date: day, occasion: 'Weekend' },
      { date: '2026-03-20', occasion: 'Travel', weather: { temp: 2, condition: 'Rainy' } },
      { date: '2026-03-21', occasion: 'Evening', weather: { temp: 29, condition: 'Sunny' } },
    ],
    { reuse: true },
  )
  const [work, travel, evening] = week.days
  assert.deepEqual(work.look, booked)
  assert.equal(work.existing, true)
  assert.ok(travel.look?.ids.includes('my-boots') && travel.look.ids.includes('my-trench'))
  assert.ok(!travel.look.ids.includes('my-shirt'))
  assert.ok(evening.look && !evening.pieces.some((p) => p.category === 'Outerwear'))
  assert.ok(!week.packed.some((p) => p.laundry))
  assert.deepEqual(data, before)
})
