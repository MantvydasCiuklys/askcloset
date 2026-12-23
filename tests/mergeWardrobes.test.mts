import { test } from 'node:test'
import assert from 'node:assert/strict'
import { basicPiece } from '../src/basics.ts'
import { mergeWardrobes, same } from '../src/mergeWardrobes.ts'
import { freshData, makeLook, type Data } from '../src/stylist.ts'

const tee = basicPiece('tee', 'White', 'tee')
const jeans = basicPiece('jeans', 'Blue', 'jeans')
const sneakers = basicPiece('sneakers', 'White', 'sneakers')
const boots = basicPiece('boots', 'Black', 'boots')
const look = makeLook([tee, jeans, sneakers], 'Work')
const base: Data = {
  ...freshData(),
  items: [tee, jeans, sneakers],
  saved: [look],
  plan: { '2026-12-20': look },
  worn: [{ date: '2026-12-10', ids: look.ids, occasion: 'Work' }],
}

test('different edits on two devices all stay', () => {
  const mine: Data = {
    ...base,
    items: [boots, { ...tee, laundry: true }, jeans, sneakers],
    worn: [...base.worn!, { date: '2026-12-18', ids: look.ids, occasion: 'Weekend' }],
    notes: { '2026-12-24': 'Dinner' },
  }
  const theirs: Data = {
    ...base,
    items: [basicPiece('knit', 'Red', 'knit'), { ...tee, paidCents: 2000 }, jeans, sneakers],
    plan: { ...base.plan, '2026-12-21': look },
    notes: { '2026-12-19': 'Train' },
    budgetCents: 9000,
  }
  const merged = mergeWardrobes(base, mine, theirs)!
  assert.deepEqual(
    merged.items.map((piece) => piece.id),
    ['boots', 'knit', 'tee', 'jeans', 'sneakers'],
  )
  assert.deepEqual(merged.items[2], { ...tee, laundry: true, paidCents: 2000 })
  assert.deepEqual(Object.keys(merged.plan), ['2026-12-20', '2026-12-21'])
  assert.deepEqual(
    merged.worn!.map((wear) => wear.date),
    ['2026-12-10', '2026-12-18'],
  )
  assert.deepEqual(merged.notes, { '2026-12-19': 'Train', '2026-12-24': 'Dinner' })
  assert.equal(merged.budgetCents, 9000)
})

test('removals stay removed on either side', () => {
  const mine = { ...base, saved: [] }
  const theirs = { ...base, plan: {}, items: [{ ...tee, stored: true }, jeans, sneakers] }
  const merged = mergeWardrobes(base, mine, theirs)!
  assert.deepEqual([merged.saved, merged.plan], [[], {}])
  assert.equal(merged.items[0].stored, true)
})

test('two different changes to the same thing are left to the owner', () => {
  const rename = (name: string) => ({ ...base, items: [{ ...tee, name }, jeans, sneakers] })
  assert.equal(mergeWardrobes(base, rename('Gym tee'), rename('Old tee')), undefined)
  assert.ok(mergeWardrobes(base, rename('Gym tee'), rename('Gym tee')))

  const other = makeLook([tee, jeans, boots], 'Work')
  const plan = (date: string, next = other): Data => ({
    ...base,
    items: [...base.items, boots],
    plan: { ...base.plan, [date]: next },
  })
  assert.equal(mergeWardrobes(base, plan('2026-12-20'), { ...base, plan: {} }), undefined)
  assert.ok(mergeWardrobes(base, plan('2026-12-22'), plan('2026-12-23')))

  // Edited here, removed there.
  const removed = { ...base, saved: [], plan: {}, items: [jeans, sneakers] }
  assert.equal(mergeWardrobes(base, rename('Gym tee'), removed), undefined)
  assert.equal(mergeWardrobes(base, removed, rename('Gym tee')), undefined)
})

test('an outfit never loses a piece that the other device removed', () => {
  const plain = { ...base, saved: [], plan: {} }
  const mine = { ...plain, plan: { '2026-12-22': look } }
  const theirs = { ...plain, items: [tee, jeans] }
  assert.equal(mergeWardrobes(plain, mine, theirs), undefined)
  assert.equal(mergeWardrobes(plain, theirs, mine), undefined)
})

test('settings follow the device in use, and key order does not matter', () => {
  const mine: Data = { ...base, occasion: 'Work', weather: { temp: 4, condition: 'Rainy' } }
  const theirs: Data = {
    ...base,
    occasion: 'Travel',
    weather: { condition: 'Sunny', temp: 9 },
    name: 'Ona',
  }
  const merged = mergeWardrobes(base, mine, theirs)!
  assert.deepEqual([merged.occasion, merged.weather.temp, merged.name], ['Work', 4, 'Ona'])
  assert.ok(same({ a: 1, b: { c: [1, 2], d: undefined } }, { b: { c: [1, 2] }, a: 1 }))
  assert.ok(!same([1, 2], [2, 1]))
  assert.ok(!same({ a: null }, {}))
})

test('random edits: nothing is invented, and an unchanged side takes the other', () => {
  let seed = 7
  const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n
  const ids = Array.from({ length: 8 }, (_, i) => 'p' + i)
  const piece = (id: string) => ({ ...tee, id })
  const start: Data = { ...base, items: ids.slice(0, 5).map(piece), saved: [], plan: {}, worn: [] }
  function edit(data: Data, side: string): Data {
    const next = structuredClone(data)
    for (let i = random(4); i > 0; i--) {
      const at = random(Math.max(1, next.items.length))
      const kind = random(5)
      if (kind === 0) next.items.unshift(piece(side + i + random(99)))
      else if (kind === 1) next.items.splice(at, 1)
      else if (kind === 2 && next.items[at]) next.items[at].laundry = !next.items[at].laundry
      else if (kind === 3 && next.items[at]) next.items[at].note = side
      else next.notes = { ...next.notes, ['2026-12-1' + random(9)]: side + random(3) }
    }
    return next
  }
  let combined = 0
  for (let round = 0; round < 3000; round++) {
    const mine = edit(start, 'a')
    const theirs = edit(start, 'b')
    if (new Set(mine.items.map((p) => p.id)).size !== mine.items.length) continue
    if (new Set(theirs.items.map((p) => p.id)).size !== theirs.items.length) continue
    assert.ok(same(mergeWardrobes(start, start, theirs), theirs))
    assert.ok(same(mergeWardrobes(start, mine, start), mine))
    const merged = mergeWardrobes(start, mine, theirs)
    if (!merged) continue
    combined++
    const has = (data: Data, id: string) => data.items.some((p) => p.id === id)
    for (const id of new Set([...mine.items, ...theirs.items, ...start.items].map((p) => p.id))) {
      const expected = has(start, id) ? has(mine, id) && has(theirs, id) : true
      assert.equal(has(merged, id), expected)
    }
    assert.equal(new Set(merged.items.map((p) => p.id)).size, merged.items.length)
  }
  assert.ok(combined > 1000, String(combined))
})
