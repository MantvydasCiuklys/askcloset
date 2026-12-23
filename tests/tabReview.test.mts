import { test } from 'node:test'
import assert from 'node:assert/strict'
import { basicPiece } from '../src/basics.ts'
import { freshData, type Data, type Piece } from '../src/stylist.ts'
import { planTabChanges } from '../src/tabReview.ts'

const prepend = (base: Data, ...pieces: Piece[]) => ({ ...base, items: [...pieces, ...base.items] })
const tee = basicPiece('tee', 'Blue', 'mine')
const jeans = basicPiece('jeans', 'Black', 'other')

test('disjoint settings and matching weather changes combine even with reordered keys', () => {
  const base = freshData()
  const mine = { ...base, name: 'Jo', weather: { ...base.weather, city: 'Oslo' } }
  const theirs: Data = {
    ...base,
    preference: 'Casual',
    occasion: 'Work',
    weather: { city: 'Oslo', ...base.weather },
  }
  const { review, combined } = planTabChanges(base, mine, theirs, true)
  assert.deepEqual(review, {
    mine: ['name', 'weather'],
    theirs: ['preference', 'occasion', 'weather'],
    conflicts: [],
    canCombine: true,
    canKeepMine: false,
    mineValues: { name: 'Jo', weather: '18°C · Partly cloudy' },
    theirsValues: { preference: 'Casual', occasion: 'Work', weather: '18°C · Partly cloudy' },
    combinedCount: 0,
    mineCount: 0,
    theirsCount: 0,
    mineAdded: 0,
    theirsAdded: 0,
  })
  assert.deepEqual(combined, { ...theirs, name: 'Jo' })
})

test('conflicting scalar edits and different parts of the same weather object require review', () => {
  const base = freshData()
  const mine = { ...base, name: 'Jo', weather: { ...base.weather, temp: 10 } }
  const theirs = { ...base, name: 'Pat', weather: { ...base.weather, city: 'Oslo' } }
  const { review, combined, keepMine, keepTheirs } = planTabChanges(base, mine, theirs, false)
  assert.deepEqual(review.conflicts, ['name', 'weather'])
  assert.equal(review.canCombine, false)
  assert.equal(review.canKeepMine, false)
  assert.equal(combined, undefined)
  assert.equal(keepMine, undefined)
  assert.equal(keepTheirs, undefined)
})

test('one conflicting name permits either choice without losing other changes or additions', () => {
  const base = { ...freshData(), name: 'Taylor' }
  const mine: Data = { ...prepend(base, tee), shopping: [], name: '', occasion: 'Work' }
  const theirs: Data = { ...prepend(base, jeans), name: 'Jo', preference: 'Minimal' }
  const { review, combined, keepMine, keepTheirs } = planTabChanges(base, mine, theirs, true)
  assert.equal(combined, undefined)
  assert.deepEqual(review.conflicts, ['name'])
  assert.equal(review.canCombine, false)
  assert.equal(review.canKeepMine, true)
  assert.equal(review.combinedCount, 2)
  assert.deepEqual(review.mineValues, { name: '', occasion: 'Work' })
  assert.deepEqual(review.theirsValues, { name: 'Jo', preference: 'Minimal' })
  const expected = { ...prepend(base, tee, jeans), occasion: 'Work', preference: 'Minimal' }
  assert.deepEqual(keepMine, { ...expected, name: '' })
  assert.deepEqual(keepTheirs, { ...expected, name: 'Jo' })
})

test('weather choices retain the whole setting privately and show only rounded °C and condition', () => {
  const base = freshData()
  const mine = { ...base, name: 'Jo', weather: { ...base.weather, temp: 9.7, city: 'Oslo', lat: 60 } }
  const theirs = { ...base, weather: { ...base.weather, temp: -2.2, lon: 5, updated: 123 } }
  const { review, keepMine, keepTheirs } = planTabChanges(base, mine, theirs, false)
  assert.deepEqual(review.mineValues, { name: 'Jo', weather: '10°C · Partly cloudy' })
  assert.deepEqual(review.theirsValues, { weather: '-2°C · Partly cloudy' })
  assert.deepEqual(keepMine, mine)
  assert.deepEqual(keepTheirs, { ...theirs, name: 'Jo' })
})

test('a deletion and linked changes survive another tab changing only settings', () => {
  const base = { ...freshData(), shopping: [], worn: [] }
  const mine = { ...base, items: base.items.slice(1), shopping: undefined, ratings: { tee: 1 } }
  const theirs = { ...base, name: 'Jo' }
  for (const [a, b] of [
    [mine, theirs],
    [theirs, mine],
  ]) {
    assert.deepEqual(planTabChanges(base, a, b, false).combined, { ...mine, name: 'Jo' })
  }
})

test('only unchanged suffixes with disjoint additions combine, in each tab’s original order', () => {
  const base = freshData()
  const top = basicPiece('tee', 'White', 'white')
  const mine = prepend(base, tee, top)
  const theirs = prepend(base, jeans)
  const { review, combined } = planTabChanges(base, mine, theirs, true)
  assert.deepEqual(review, {
    mine: ['wardrobe'],
    theirs: ['wardrobe'],
    conflicts: [],
    canCombine: true,
    canKeepMine: false,
    mineValues: {},
    theirsValues: {},
    combinedCount: 3,
    mineCount: 2,
    theirsCount: 1,
    mineAdded: 2,
    theirsAdded: 1,
  })
  assert.deepEqual(combined, prepend(base, tee, top, jeans))
  assert.deepEqual(planTabChanges(base, mine, structuredClone(mine), true).combined, mine)
  assert.equal(mine.items.length, base.items.length + 2)
})

test('wardrobe review shows counts without garment details, including replacements at unchanged totals', () => {
  const base = prepend(freshData(), tee)
  const mine = {
    ...base,
    name: 'Private owner',
    items: [{ ...tee, name: 'Private edit' }, ...base.items.slice(1)],
  }
  const photo = { ...jeans, template: undefined, photo: 'private-photo', modelId: 'private-model' }
  const theirs = { ...base, items: [photo, ...base.items.slice(1)] }
  const { review } = planTabChanges(base, mine, theirs, false)
  assert.deepEqual(review, {
    mine: ['name', 'wardrobe'],
    theirs: ['wardrobe'],
    conflicts: ['wardrobe'],
    canCombine: false,
    canKeepMine: false,
    mineValues: { name: 'Private owner' },
    theirsValues: {},
    mineCount: 1,
    theirsCount: 1,
    mineAdded: 0,
    theirsAdded: 1,
  })
})

test('an addition never restores a deletion, overwrites links, or merges duplicate IDs or basics', () => {
  const base = freshData()
  const mine = prepend(base, tee)
  const other = prepend(base, jeans)
  for (const branch of [
    { ...base, items: base.items.slice(1) },
    { ...base, items: [...base.items, jeans] },
    { ...other, items: [jeans, ...base.items.slice().reverse()] },
    { ...other, shopping: [{ piece: jeans, status: 'wish' as const, date: 123 }] },
    { ...other, ratings: { tee: 1 } },
    { ...other, worn: [] },
    prepend(base, { ...jeans, id: tee.id }),
    prepend(base, { ...tee, id: 'duplicate' }),
    prepend(base, { ...tee, id: 'photo', template: undefined, photo: 'upload' }),
    prepend(base, jeans, { ...jeans, id: 'again' }),
    prepend(base, { ...jeans, id: base.items[0].id }),
  ]) {
    const { review, combined } = planTabChanges(base, mine, branch, false)
    assert.deepEqual(review.conflicts, ['wardrobe'])
    assert.equal(review.canCombine, false)
    assert.equal(review.canKeepMine, false)
    assert.equal(combined, undefined)
  }
})

test('neither choice is offered if either possible resolution exceeds storage limits', () => {
  const base = freshData()
  const large = '界'.repeat(1_500_000)
  const name = { ...base, name: large }
  const weather = { ...base, name: 'Jo', weather: { ...base.weather, city: large } }
  for (const guest of [true, false]) {
    for (const [a, b] of [
      [name, weather],
      [weather, name],
    ]) {
      const { review, keepMine, keepTheirs } = planTabChanges(base, a, b, guest)
      assert.deepEqual(review.conflicts, ['name'])
      assert.equal(review.canKeepMine, false)
      assert.equal(review.combinedCount, undefined)
      assert.equal(keepMine, undefined)
      assert.equal(keepTheirs, undefined)
    }
  }
})

test('combined snapshots respect guest UTF-16 and API UTF-8 limits', () => {
  const base = freshData()
  const mine = { ...base, name: '界'.repeat(1_500_000) }
  const theirs = { ...base, weather: { ...base.weather, city: '界'.repeat(1_500_000) } }
  assert.ok(planTabChanges(base, mine, base, true).combined)
  for (const guest of [true, false]) {
    const { review, combined } = planTabChanges(base, mine, theirs, guest)
    assert.equal(review.canCombine, false)
    assert.equal(combined, undefined)
  }
})

test('sizes and a budget set in one tab combine with clothes added in the other', () => {
  const base = freshData()
  const mine: Data = { ...base, sizes: { Tops: 'M', Shoes: '38' }, budgetCents: 15000 }
  const theirs = prepend(base, tee)
  const { review, combined } = planTabChanges(base, mine, theirs, true)
  assert.deepEqual(review.mine, ['sizes', 'budgetCents'])
  assert.deepEqual(review.mineValues, { sizes: 'M, 38', budgetCents: '€150.00' })
  assert.deepEqual(combined, { ...theirs, sizes: mine.sizes, budgetCents: 15000 })

  // Clearing the budget in one tab and changing it in the other is a choice.
  const { budgetCents, ...cleared } = mine
  const choice = planTabChanges(mine, cleared, { ...mine, budgetCents: 9000 }, true)
  assert.equal(budgetCents, 15000)
  assert.deepEqual(choice.review.conflicts, ['budgetCents'])
  assert.equal(choice.review.mineValues.budgetCents, '')
  assert.equal(choice.keepTheirs?.budgetCents, 9000)
  assert.equal(choice.keepMine?.budgetCents, undefined)
})
