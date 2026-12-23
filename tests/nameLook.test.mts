import test from 'node:test'
import assert from 'node:assert/strict'
import { basicPiece } from '../src/basics.ts'
import { freshData, makeLook, type Data } from '../src/stylist.ts'
import { nameLook } from '../src/wardrobeEdits.ts'
import { restoreWardrobe } from '../src/wardrobeState.ts'

const items = [
  basicPiece('tee', 'White', 'tee'),
  basicPiece('jeans', 'Blue', 'jeans'),
  basicPiece('sneakers', 'White', 'shoes'),
  basicPiece('dress', 'Black', 'dress'),
]
const casual = makeLook(items.slice(0, 3), 'Everyday')
const evening = makeLook([items[3], items[2]], 'Evening')
const data: Data = {
  ...freshData(),
  items,
  saved: [casual, evening],
  plan: { '2027-03-28': makeLook(items.slice(0, 3), 'Work'), '2027-03-29': evening },
}

test('a name reaches every copy of the outfit and nothing else', () => {
  const { next, look } = nameLook(data, casual, '  Friday   dinner ')
  assert.equal(look.title, 'Friday dinner')
  assert.deepEqual(
    [next.saved, Object.values(next.plan)].map((looks) => looks.map((l) => l.title)),
    [
      ['Friday dinner', evening.title],
      ['Friday dinner', evening.title],
    ],
  )
  assert.equal(next.plan['2027-03-28'].occasion, 'Work')
  assert.deepEqual(restoreWardrobe(JSON.parse(JSON.stringify(next))).saved, next.saved)
  // Without a name, the outfit is exactly what it was.
  assert.deepEqual(nameLook(next, look, '').next, data)
})
