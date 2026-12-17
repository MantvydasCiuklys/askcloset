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
