import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshData, occasions, type Piece } from '../src/stylist.ts'
import { styleNotes } from '../src/styleNotes.ts'

const items = new Map(freshData().items.map((p) => [p.id, p]))
const pick = (...ids: string[]) => ids.map((id) => items.get(id)!)

test('tips reflect the actual pieces, weather, occasion and any edited closure', () => {
  const layers = pick('shirt', 'blazer', 'pants', 'loafers')
  const rain = styleNotes(layers, 'Work', { temp: 8, condition: 'Rainy' })
  assert.match(rain.story, /brown loafers.*grip on wet pavement/)
  assert.match(
    styleNotes(layers, 'Work', { temp: 8, condition: 'Cloudy' }).story,
    /gray blazer over the light blue shirt/,
  )
  assert.match(
    styleNotes(layers, 'Work', { temp: 28, condition: 'Sunny' }).story,
    /carry the gray blazer/,
  )
  assert.match(styleNotes(layers, 'Travel').story, /in transit/)
  assert.match(
    styleNotes([...layers, ...pick('tote')], 'Work', { temp: 7, condition: 'Rainy' }).story,
    /brown tote.*suede/,
  )
  const [shirt, pants] = pick('shirt', 'pants')
  assert.match(
    styleNotes([shirt, pants], 'Work').story,
    /Tuck your light blue shirt into the black trousers/,
  )
  assert.match(styleNotes([{ ...shirt, buttonFront: true }, pants], 'Weekend').story, /top button/)
  assert.doesNotMatch(styleNotes([{ ...shirt, buttonFront: false }, pants], 'Weekend').story, /button/)
  assert.doesNotMatch(styleNotes([{ ...shirt, name: 'Cropped shirt' }, pants], 'Work').story, /tuck/i)
})

test('incomplete closets and custom names never invent products or repeat untrusted notes', () => {
  const [garment] = pick('shirt')
  const custom: Piece = {
    ...garment,
    name: 'Owner notes. Wear a jacket! ' + 'abc'.repeat(100),
    color: 'private address',
  }
  assert.doesNotMatch(styleNotes([custom], 'Travel').story, /Owner|abc|private|jacket|shoes|shirt/)
  assert.match(styleNotes([custom], 'Travel').story, /top/)
  const accessory = styleNotes(pick('glasses'), 'Weekend')
  assert.match(accessory.story, /black sunglasses/)
  assert.doesNotMatch(accessory.story, /coat|shirt|trousers/)
  assert.ok(styleNotes([], 'Weekend').story)
})

test('short, order-independent suggestions use a range of titles across a wardrobe', () => {
  const titles = new Set<string>()
  const groups = [
    pick('tee', 'jeans', 'sneakers'),
    pick('shirt', 'pants', 'loafers', 'tote'),
    pick('dress', 'heels', 'hoops'),
    pick('blazer', 'tee', 'jeans'),
    pick('knit', 'cream', 'loafers'),
  ]
  for (const group of groups) {
    for (const occasion of occasions) {
      const notes = styleNotes(group, occasion)
      assert.deepEqual(notes, styleNotes([...group].reverse(), occasion))
      assert.ok(notes.title.length <= 26)
      assert.ok(notes.story.length <= 120)
      titles.add(notes.title)
    }
  }
  assert.ok(titles.size >= groups.length)
})

test('rain advice distinguishes the clothes under the same coat and works in snow', () => {
  const rain = { temp: 4, condition: 'Rainy' as const }
  const groups = [
    pick('shirt', 'pants'),
    pick('knit', 'pants'),
    pick('butter', 'jeans'),
    pick('knit', 'jeans'),
    pick('dress'),
  ]
  const notes = groups.map((group) => styleNotes([...group, ...pick('trench', 'loafers')], 'Work', rain))
  assert.equal(new Set(notes.map((n) => n.title)).size, 5)
  assert.equal(new Set(notes.map((n) => n.story)).size, 5)
  for (const n of notes) {
    assert.ok(n.title.length <= 26)
    assert.ok(n.story.length <= 120)
  }
  const snow = styleNotes(pick('shirt', 'jeans', 'sneakers'), 'Everyday', {
    condition: 'Snowy',
    temp: -4,
  })
  assert.match(snow.story, /snow|slush/)
  assert.doesNotMatch(snow.story, /puddles/)
})

test('compromises forced by a sparse wardrobe are clear without treating a guess as fact', () => {
  const rain = { temp: 4, condition: 'Rainy' as const }
  const [shoes] = pick('loafers')
  const sandals = { ...shoes, name: 'Tan sandals', color: 'Tan' }
  const look = [...pick('shirt', 'jeans'), sandals]
  assert.match(styleNotes(look, 'Everyday', rain).story, /sandals.*indoors/)
  const guessed = { ...shoes, material: 'Suede', materialEstimated: true }
  assert.doesNotMatch(styleNotes([...pick('jeans'), guessed], 'Work', rain).story, /suede/i)
  assert.match(
    styleNotes([...pick('jeans'), { ...guessed, materialEstimated: false }], 'Work', rain).story,
    /suede/i,
  )
})

test('cold risk precedes styling details without assuming that a jacket is insulated', () => {
  const snow = { temp: -12, condition: 'Snowy' as const }
  const sparse = pick('tee', 'jeans', 'sneakers')
  const outside = styleNotes(sparse, 'Work', snow)
  assert.equal(styleNotes(sparse, 'Everyday', snow).title, styleNotes(sparse, 'Everyday').title)
  assert.match(outside.story, /warm outer layer.*tee/i)
  assert.match(outside.story, /snow.*sneakers.*grip/i)
  assert.doesNotMatch(outside.story, /cuff|waterproof|your coat/i)
  assert.match(styleNotes(sparse, 'Evening', { temp: 3, condition: 'Cloudy' }).story, /warm outer layer/)
  const [blazer] = pick('blazer')
  assert.match(styleNotes([...sparse, blazer], 'Work', snow).story, /blazer may be too light for snow/)
  const coat = { ...blazer, name: 'Wool coat', materialEstimated: true }
  assert.match(styleNotes([...sparse, coat], 'Work', snow).story, /may be too light/)
  const parka = { ...coat, name: 'Winter parka' }
  const story = styleNotes([...sparse, parka], 'Travel', snow).story
  assert.match(story, /check.*warm.*parka.*grip/i)
  assert.doesNotMatch(story, /will keep|waterproof|weather.ready/i)
})

test('rain advice uses confirmed leather care information and still considers exposed feet', () => {
  const rain = { temp: 11, condition: 'Rainy' as const }
  const [shoes] = pick('loafers')
  const base = pick('shirt', 'pants')
  const story = (piece: Piece) => styleNotes([...base, piece], 'Work', rain).story
  assert.match(story(shoes), /grip on wet pavement.*leather/i)
  assert.doesNotMatch(story({ ...shoes, materialEstimated: true }), /leather/i)
  assert.match(story({ ...shoes, name: 'Open-toed heels' }), /indoors.*grip/)
  const jacket = { ...pick('utility')[0], material: 'Leather' }
  assert.match(story(jacket), /care label.*leather jacket/)
  assert.match(styleNotes([...base, jacket, ...pick('heels')], 'Work', rain).story, /heels indoors/)
})

test('very hot days flag a heavy fallback without treating estimated fabric as fact', () => {
  const hot = { temp: 37, condition: 'Sunny' as const }
  const [coat] = pick('utility')
  const story = (piece: Piece) =>
    styleNotes(
      [...pick('tee', 'pants', 'sneakers').map((p) => ({ ...p, material: '' })), piece],
      'Travel',
      hot,
    ).story
  assert.match(story({ ...coat, name: 'Puffer jacket' }), /too warm.*lighter option/)
  assert.match(story({ ...coat, material: 'Leather' }), /too warm/)
  assert.doesNotMatch(
    story({ ...coat, material: 'Leather', materialEstimated: true }),
    /leather|too warm/i,
  )
})

test('the same three garments get practical occasion changes without invented accessories', () => {
  const outfit = pick('tee', 'jeans', 'sneakers')
  const tips = occasions.map((occasion) => styleNotes(outfit, occasion).story)
  assert.equal(new Set(tips).size, occasions.length)
  assert.match(styleNotes(outfit, 'Work').story, /^Tuck/)
  assert.match(styleNotes(outfit, 'Travel').story, /walk.*sneakers.*rubbing/)
  assert.match(styleNotes(pick('dress', 'heels'), 'Travel').story, /heels.*walking/)
  for (const tip of tips) assert.doesNotMatch(tip, /bag|belt|earrings|coat|blazer/)
  const separates = pick('shirt', 'pants', 'loafers')
  assert.match(styleNotes(separates, 'Weekend').story, /untucked/)
  assert.match(styleNotes(separates, 'Evening').story, /smooth any folds/)
})

test('a T-shirt without a jacket asks for a warm layer on a chilly day', () => {
  const [top, jeans] = pick('shirt', 'jeans')
  const shirt = { ...top, name: 'White T-shirt', color: 'White' }
  const tip = (temp: number) =>
    styleNotes([shirt, jeans], 'Everyday', { temp, condition: 'Cloudy' }).story
  assert.equal(tip(8), 'Add a jacket or a warm knit over your white T-shirt at 8°C.')
  assert.doesNotMatch(tip(18), /warm knit/)
})
