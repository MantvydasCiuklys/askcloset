import { completeOutfit } from '../src/outfitBase.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { basicPiece } from '../src/basics.ts'
import { acceptSuggestions, distinctOutfits, movePlan, previewWardrobe } from '../src/planChanges.ts'
import { freshData, makeLook, recommend, type Data } from '../src/stylist.ts'
import { planWeek } from '../src/weekPlan.ts'

const days = ['2026-07-14', '2026-07-15', '2026-07-16']
const samples = freshData()
const outfit = recommend(samples, 'Any style', undefined, 0, days[0])[0]
const pieces = [
  basicPiece('tee', 'White', 'top'),
  basicPiece('jeans', 'Blue', 'pants'),
  basicPiece('sneakers', 'White', 'shoe'),
]
const mine = makeLook(pieces, 'Everyday')
const [first, second, third] = days
const data: Data = {
  ...samples,
  items: [...pieces, ...samples.items],
  plan: { [first]: outfit, [second]: mine },
}
test('a sample can be replaced only on the chosen dates with a personal outfit', () => {
  const original = structuredClone(data)
  const preview = previewWardrobe(data, days)
  assert.deepEqual(preview.replaceSamples, [first])
  assert.deepEqual(Object.keys(preview.data.plan), [second])
  assert.equal(previewWardrobe(data, [second]).data, data)
  const week = planWeek(
    preview.data,
    days.map((date) => ({ date, occasion: 'Work' })),
  )
  const additions = Object.fromEntries(week.days.map((day) => [day.date, day.look!]))
  assert.equal(distinctOutfits(Object.values(additions)), 1)
  assert.deepEqual(acceptSuggestions(data, { additions, replaceSamples: [] }).changed, [third])
  const result = acceptSuggestions(data, { additions, replaceSamples: days })
  assert.deepEqual(result.changed, [first, third])
  assert.equal(result.plan[second], mine)
  assert.deepEqual(data, original)
})

test('incomplete records, mixed ownership, new saves, and laundry are never overwritten', () => {
  const additions = { [first]: mine }
  for (const previous of [
    mine,
    { ...mine, ids: [] },
    { ...mine, ids: ['unknown'] },
    { ...mine, ids: ['top', outfit.ids[0]] },
  ]) {
    const changed = acceptSuggestions(
      { ...data, plan: { [first]: previous } },
      { additions, replaceSamples: days },
    )
    assert.equal(changed.plan[first], previous)
    assert.deepEqual(changed.changed, [])
  }
  assert.deepEqual(
    acceptSuggestions(
      { ...data, items: data.items.map((p) => (p.id === 'top' ? { ...p, laundry: true } : p)) },
      { additions, replaceSamples: days },
    ).changed,
    [],
  )
  assert.deepEqual(
    acceptSuggestions(data, { additions: { [first]: outfit }, replaceSamples: days }).changed,
    [],
  )
  assert.deepEqual(
    acceptSuggestions(samples, { additions: { [first]: outfit }, replaceSamples: [] }).changed,
    [first],
  )
})

test('planning needs a full outfit, including shoes, whatever the source', () => {
  assert.equal(completeOutfit(pieces), true)
  assert.equal(completeOutfit(pieces.slice(1)), false)
  assert.equal(completeOutfit(pieces.slice(0, 2)), false)
  assert.equal(completeOutfit([basicPiece('dress', 'Black', 'dress'), pieces[2]]), true)
  assert.equal(
    completeOutfit([{ ...pieces[0], id: 'suede', category: 'Outerwear' }, ...pieces.slice(1)]),
    false,
  )
})

test('moving an outfit leaves its day open, or trades places with the plan there', () => {
  const plan = { [first]: outfit, [second]: mine }
  assert.deepEqual(movePlan(plan, first, third), { [second]: mine, [third]: outfit })
  assert.deepEqual(movePlan(plan, first, second), { [first]: mine, [second]: outfit })
  assert.equal(movePlan(plan, first, first), plan)
  assert.equal(movePlan(plan, third, first), plan)
})
