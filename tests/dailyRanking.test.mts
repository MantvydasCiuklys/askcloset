import { test } from 'node:test'
import assert from 'node:assert/strict'
import { basicCatalog, basicPiece } from '../src/basics.ts'
import { closetList } from '../src/closetList.ts'
import { weatherFit } from '../src/dailyRanking.ts'
import { daysFrom, longestTrip } from '../src/planDates.ts'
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
// A test can put shoes in laundry without changing any later fixture.
const pick = (...templates: string[]) =>
  basics.filter((p) => templates.includes(p.template!)).map((p) => ({ ...p }))
const wardrobe = (items: Piece[] = basics.map((p) => ({ ...p }))) => ({
  ...freshData(),
  firstDay: day,
  items,
})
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

test('a partially filled final page wraps only after every outfit has had a turn', () => {
  const [shoe] = pick('sneakers')
  const shoes = Array.from({ length: 12 }, (_, i) => ({
    ...shoe,
    id: 'shoe' + i,
    template: undefined,
    photo: 'shoe-' + i,
  }))
  for (const size of [4, 5, 6, 9, 10, 11, 12]) {
    const data = wardrobe([...pick('tee', 'jeans'), ...shoes.slice(0, size)])
    const page = (round: number) => recommend(data, 'Any style', undefined, round, day)
    const pages = Array.from({ length: size }, (_, i) => page(i))
    assert.ok(pages.every((looks) => looks.length === Math.min(size, 5)))
    assert.equal(new Set(pages.map((looks) => keyFor(looks[0]))).size, size)
    assert.equal(new Set(pages.flat().slice(0, size).map(keyFor)).size, size)
    assert.deepEqual(page(size), pages[0])
  }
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

test('snow picks favor winter shoes and outerwear over dressier pieces, with honest sparse and locked fallbacks', () => {
  const parka: Piece = { ...pick('utility')[0], name: 'Winter parka', id: 'parka' }
  const boots: Piece = { ...pick('boots')[0], name: 'Snow boots', id: 'winter' }
  const heels: Piece = { ...boots, name: 'Heeled ankle boots', id: 'heeled', style: 'Elegant' }
  const data: Data = {
    ...wardrobe([...pick('tee', 'jeans', 'sneakers', 'blazer', 'boots'), parka, boots, heels]),
    occasion: 'Evening',
    weather: { temp: -12, condition: 'Snowy' },
  }
  const suggest = (pin?: string) => recommend(data, 'Elegant', pin, 0, day)
  const practical = suggest()
  assert.ok(
    practical.length && practical.every((l) => l.ids.includes('winter') && l.ids.includes('parka')),
  )
  const locked = suggest('heeled')[0]
  assert.ok(locked.ids.includes('heeled'))
  assert.match(locked.story, /boots indoors/)
  parka.laundry = true
  const thin = suggest()[0]
  assert.ok(thin.ids.includes('my-blazer') && !thin.ids.includes('parka'))
  assert.match(thin.story, /too light for snow/)
  data.items = pick('tee', 'jeans', 'sneakers')
  const sparse = suggest()[0]
  assert.deepEqual(sparse.ids, ['my-tee', 'my-jeans', 'my-sneakers'])
  assert.match(sparse.story, /warm outer layer.*sneakers.*grip/)
})

test('a suede caution does not promote sandals for walking in snow', () => {
  const boots = { ...pick('boots')[0], name: 'Snow boots', material: 'Suede' }
  const sandals = { ...pick('sneakers')[0], name: 'Sandals' }
  const data: Data = {
    ...wardrobe([...pick('tee', 'jeans'), boots, sandals]),
    weather: { temp: -16, condition: 'Snowy' },
  }
  const [look] = recommend(data, 'Any style', undefined, 0, day)
  assert.ok(look.ids.includes(boots.id))
  assert.match(look.story, /warm outer layer.*boots.*suede/)
  const [kept] = recommend(data, 'Any style', sandals.id, 0, day)
  assert.ok(kept.ids.includes(sandals.id))
  assert.match(kept.story, /sandals indoors/)
})

test('rain boots in mild rain and lighter options in extreme heat win ahead of less suitable favorites', () => {
  const rain: Piece = { ...pick('boots')[0], name: 'Rain boots', id: 'rain' }
  const coat: Piece = { ...pick('utility')[0], name: 'Down jacket', id: 'coat' }
  const data: Data = {
    ...wardrobe([...pick('tee', 'shirt', 'jeans', 'sneakers', 'loafers', 'boots', 'knit'), rain, coat]),
    occasion: 'Work',
    weather: { temp: 12, condition: 'Rainy' },
  }
  const suggest = (pin?: string) => recommend(data, 'Classic', pin, 0, day)
  assert.ok(suggest()[0].ids.includes('rain'))
  data.weather = { temp: 36, condition: 'Sunny' }
  for (const look of suggest()) {
    assert.ok(!look.ids.some((id) => ['rain', 'my-boots', 'coat', 'my-knit'].includes(id)))
  }
  const kept = suggest('coat')[0]
  assert.ok(kept.ids.includes('coat'))
  assert.match(kept.story, /too warm.*lighter option/)
  rain.name = 'Wellies'
  assert.ok(suggest().every((look) => !look.ids.includes(rain.id)))
  assert.match(suggest('rain')[0].story, /wellies.*too warm/)
})

test('a sample look retains its outfit but replaces generic styling advice in cold rain', () => {
  const data = freshData()
  data.occasion = 'Work'
  data.weather = { temp: 4, condition: 'Rainy' }
  const sample = ['trench', 'breton', 'pants', 'loafers', 'redbag']
  const [look] = recommend(data, 'Classic', undefined, 0, day, sample)
  assert.equal(keyFor(look), keyFor({ ids: sample }))
  assert.match(look.story, /warm layer.*loafers.*wet pavement/)
  assert.doesNotMatch(look.story, /roll the cuffs/i)
})

test('a pinned color on a travel day does not force heeled shoes', () => {
  const red = basicPiece('tee', 'Red', 'red')
  const flats = { ...pick('sneakers')[0], color: 'Green' }
  const heels = { ...pick('heels')[0], name: 'Red pumps', color: 'Red' }
  const data: Data = { ...wardrobe([...pick('pants'), red, flats, heels]), occasion: 'Travel' }
  const options = recommend(data, 'Elegant', 'red', 0, day)
  assert.ok(options.length && options.every((look) => look.ids.includes(flats.id)))
})

test('exact image identity compares the entire vector and keeps zero-vector photos distinct from basics', () => {
  const vector = Array(512).fill(0)
  vector[0] = 0.1
  const base = pick('tee')[0]
  const upload: Piece = { ...base, id: 'one', template: undefined, photo: 'one', visual: vector }
  const copy = { ...upload, id: 'copy', photo: 'copy', visual: [...vector] }
  const similar = { ...upload, id: 'similar', photo: 'similar', visual: [...vector.slice(0, -1), 0.01] }
  const noVector = { ...upload, id: 'zero', photo: 'tee', visual: [0, 0] }
  const data = wardrobe([...pick('jeans', 'sneakers'), base, upload, copy, similar, noVector])
  const suggestions = recommend(data, 'Any style', undefined, 0, day)
  const tops = suggestions.map((look) => look.ids[0])
  assert.equal(tops.length, 4)
  assert.ok(tops.includes('similar') && tops.includes('zero') && tops.includes(base.id))
  assert.notEqual(tops.includes('one'), tops.includes('copy'))
  assert.ok(recommend(data, 'Any style', 'copy', 0, day).every((look) => look.ids.includes('copy')))
})

test('in the cold trousers come before a skirt, which still works with tights', () => {
  const legs = pick('knit', 'satin', 'pants', 'dress', 'boots', 'trench')
  const data: Data = { ...wardrobe(legs), occasion: 'Work', weather: { temp: 1, condition: 'Cloudy' } }
  const [first] = recommend(data, 'Any style', undefined, 0, day)
  assert.ok(first.ids.includes('my-pants'))
  const [skirt] = recommend(data, 'Any style', 'my-satin', 0, day)
  assert.ok(skirt.ids.includes('my-satin'))
  assert.match(skirt.story, /warm tights with your skirt/)
  // Without trousers nothing is missing, only different.
  data.items = legs.filter((p) => p.id !== 'my-pants')
  assert.ok(recommend(data, 'Any style', undefined, 0, day)[0].ids.some((id) => /satin|dress/.test(id)))
})

test('an evening leaves the backpack and shorts at home, and a cool day the sandals', () => {
  const rename = (p: Piece, name: string) => ({ ...p, id: name, name })
  const [bag] = pick('blackbag')
  const [heels] = pick('heels')
  const [pants] = pick('pants')
  const items = [
    ...pick('shirt', 'boots'),
    ...[pants, bag],
    rename(pants, 'Blue shorts'),
    rename(bag, 'Brown backpack'),
    rename(heels, 'Brown sandals'),
  ]
  const suggest = (temp: number, own = items) =>
    recommend(
      { ...wardrobe(own), occasion: 'Evening', weather: { temp, condition: 'Sunny' } },
      'Any style',
      undefined,
      0,
      day,
    )[0].ids
  for (const id of suggest(15)) assert.ok(!/shorts|backpack|sandals/.test(id), id)
  // They are still worn when there is nothing else.
  const only = items.filter((p) => !['my-pants', 'my-blackbag', 'my-boots'].includes(p.id))
  assert.ok(suggest(26, only).includes('Blue shorts'))
})

test('a coat goes to dinner before a puffer, and a warm day skips the hoodie', () => {
  const puffer = { ...pick('utility')[0], id: 'puffer', name: 'Navy puffer jacket' }
  const coat = { ...pick('trench')[0], id: 'coat', name: 'Black coat', material: 'Wool' }
  const hoodie = { ...pick('knit')[0], id: 'hoodie', name: 'Gray hoodie' }
  const items = [...pick('tee', 'dress', 'jeans', 'sneakers', 'boots'), puffer, coat, hoodie]
  const best = (occasion: Data['occasion'], temp: number) =>
    recommend(
      { ...wardrobe(items), occasion, weather: { temp, condition: 'Cloudy' } },
      'Any style',
      undefined,
      0,
      day,
    )[0].ids
  assert.ok(best('Date night', 3).includes('coat'))
  assert.ok(!best('Weekend', 24).includes('hoodie'))
  assert.ok(best('Weekend', 10).includes('hoodie'))
})

test('a turtleneck waits for cooler days and a polo shirt for warmer ones', () => {
  const top = (name: string) => ({
    ...freshData().items.find((p) => p.id === 'shirt')!,
    name,
    material: '',
  })
  const fit = (name: string, temp: number) =>
    weatherFit(top(name), { ...freshData().weather, temp, condition: 'Cloudy' }, 'Everyday')
  assert.ok(fit('Black turtleneck', 27) < 0)
  assert.equal(fit('Black turtleneck', 3), 0)
  assert.ok(fit('Navy polo shirt', 3) < 0)
  assert.equal(fit('Navy polo shirt', 27), 0)
  assert.ok(fit('Green summer dress', 8) < 0)
})

test('a plain coat beats a raincoat in snow, and a warm one beats both', () => {
  const layer = (name: string, material = '') => ({
    ...freshData().items.find((p) => p.id === 'trench')!,
    name,
    material,
  })
  const fit = (p: Piece) =>
    weatherFit(p, { ...freshData().weather, temp: -2, condition: 'Snowy' }, 'Everyday')
  const [warm, plain, rain] = [layer('Camel coat', 'Wool'), layer('Black coat'), layer('Beige raincoat')]
  assert.ok(fit(warm) > fit(plain))
  assert.ok(fit(plain) > fit(rain))
})

test('on a warm day light clothes and shoes go before a hoodie and boots', () => {
  const clothes = [
    { ...basicPiece('knit', 'Gray', 'hoodie'), name: 'Gray hoodie' },
    basicPiece('tee', 'White', 'tee'),
    basicPiece('jeans', 'Blue', 'jeans'),
    basicPiece('boots', 'Black', 'boots'),
    basicPiece('sneakers', 'White', 'sneakers'),
  ]
  const warm = { ...freshData(), items: clothes, weather: { temp: 24, condition: 'Sunny' as const } }
  assert.deepEqual(new Set(recommend(warm)[0].ids), new Set(['tee', 'jeans', 'sneakers']))
  // They are still there when nothing lighter is.
  const only = clothes.filter((p) => p.id !== 'tee' && p.id !== 'sneakers')
  assert.deepEqual(
    new Set(recommend({ ...warm, items: only })[0].ids),
    new Set(['hoodie', 'jeans', 'boots']),
  )
})

test('a two-week trip gets a different outfit each day from an ordinary wardrobe', () => {
  const { rows } = closetList(
    'white t-shirt, black t-shirt, white shirt, light blue shirt, beige sweater, blue jeans, ' +
      'black jeans, beige chinos, black trousers, black midi skirt, camel coat, white sneakers, black ankle boots',
  )
  const items = rows.flatMap((row, i) => (row.piece ? { ...row.piece, id: 'mine-' + i } : []))
  const days = daysFrom('2027-01-04', longestTrip).map((date) => ({ date, occasion: 'Travel' as const }))
  const plan = planWeek({ ...freshData(), items }, days)
  assert.equal(new Set(plan.days.map((d) => d.look?.ids.join())).size, 14)
  assert.equal(
    planWeek({ ...freshData(), items }, [...days, { ...days[0], date: '2027-02-01' }]).days.length,
    0,
  )
})
