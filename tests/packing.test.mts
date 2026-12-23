import test from 'node:test'
import assert from 'node:assert/strict'
import { basicPiece } from '../src/basics.ts'
import {
  extraIdeas,
  addExtras,
  includesDay,
  packingText,
  prunePacking,
  rememberTrip,
  validTrip,
  type Trip,
} from '../src/packing.ts'
import { freshData, makeLook, removePieces, type Data, type Weather } from '../src/stylist.ts'
import { restoreWardrobe } from '../src/wardrobeState.ts'

const saturday = '2027-03-27'
const sunday = '2027-03-28'
const monday = '2027-03-29'
const weekend = { start: saturday, count: 2 }
const tee = basicPiece('tee', 'White', 'my-tee')
const jeans = basicPiece('jeans', 'Blue', 'my-jeans')
const shoes = basicPiece('sneakers', 'White', 'my-shoes')
const dress = basicPiece('dress', 'Black', 'my-dress')
const boots = basicPiece('boots', 'Black', 'my-boots')
const casual = makeLook([tee, jeans, shoes], 'Everyday')
const evening = makeLook([dress, boots], 'Evening')
const remix = makeLook([tee, jeans, boots], 'Weekend')
const data: Data = {
  ...freshData(),
  items: [tee, jeans, shoes, dress, boots],
  plan: { [saturday]: casual, [sunday]: evening, [monday]: remix },
}
const trip: Trip = {
  ...weekend,
  sample: false,
  days: { [saturday]: casual.ids, [sunday]: evening.ids },
  checked: [tee.id, jeans.id, shoes.id],
}

test('calendar ranges include both endpoints through DST and year changes', () => {
  assert.equal(validTrip(trip), true)
  assert.equal(includesDay(weekend, saturday), true)
  assert.equal(includesDay(weekend, sunday), true)
  assert.equal(includesDay(weekend, monday), false)
  assert.equal(includesDay({ ...weekend, count: 1 }, sunday), false)
  assert.equal(includesDay({ start: '2027-10-30', count: 3 }, '2027-11-01'), true)
  assert.equal(includesDay({ start: '2026-12-31', count: 2 }, '2027-01-01'), true)
  assert.equal(includesDay({ start: '2027-02-27', count: 7 }, '2027-02-29'), false)
  assert.equal(includesDay({ start: '2028-02-27', count: 7 }, '2028-02-29'), true)
  for (const count of [0, -1, 1.5, 15, Infinity, NaN]) {
    assert.equal(validTrip({ ...trip, count }), false)
    assert.equal(includesDay({ ...weekend, count }, saturday), false)
    assert.equal(rememberTrip(data, { ...weekend, count }, false), data)
  }
})

test('saving a short weekend before packing remembers exactly its dates through a reload', () => {
  const saved = rememberTrip(data, weekend, false)
  assert.deepEqual(saved.packing, [{ ...trip, checked: [] }])
  assert.deepEqual(restoreWardrobe(JSON.parse(JSON.stringify(saved))).packing, saved.packing)
  assert.equal(data.packing, undefined)
  assert.equal(rememberTrip({ ...data, plan: {} }, weekend, false).packing, undefined)
  const reset = prunePacking(saved, { ...data, packing: [trip] })
  assert.deepEqual(reset.packing, saved.packing)
  assert.equal(prunePacking({ ...saved, plan: { [monday]: remix } }, saved).packing, undefined)
})

test('laundry removes only the dirty check even when it blocks the only outfit', () => {
  const oneDay = { ...trip, count: 1, days: { [saturday]: casual.ids } }
  const prior = { ...data, plan: { [saturday]: casual }, packing: [oneDay] }
  const items = data.items.map((p) => (p === shoes ? { ...p, laundry: true } : p))
  const dirty = prunePacking({ ...prior, items }, prior)
  const remaining = { ...oneDay, checked: [tee.id, jeans.id] }
  assert.deepEqual(dirty.packing, [remaining])
  assert.deepEqual(prunePacking({ ...dirty, items: data.items }, dirty).packing, [remaining])
  assert.deepEqual(prior.packing[0].checked, casual.ids)
  const allDirty = items.map((p) => ({ ...p, laundry: true }))
  assert.deepEqual(prunePacking({ ...dirty, items: allDirty }, dirty).packing, [
    { ...remaining, checked: [] },
  ])
})

test('an outfit change keeps checks used anywhere in the range and never reaches into Monday', () => {
  const prior = { ...data, packing: [trip] }
  const revised = prunePacking({ ...prior, plan: { ...data.plan, [saturday]: remix } }, prior)
  assert.deepEqual(revised.packing?.[0].days[saturday], remix.ids)
  assert.deepEqual(revised.packing?.[0].checked, [tee.id, jeans.id])
  const withoutJeans = prunePacking(removePieces(revised, [jeans.id]), revised)
  assert.deepEqual(withoutJeans.packing, [{ ...trip, days: { [sunday]: evening.ids }, checked: [] }])
  assert.deepEqual(
    prunePacking({ ...prior, plan: { [sunday]: evening, [monday]: remix } }, prior).packing,
    withoutJeans.packing,
  )
  const shared = makeLook([dress, shoes], 'Evening')
  const moved = prunePacking({ ...prior, plan: { [sunday]: shared } }, prior)
  assert.deepEqual(moved.packing?.[0].checked, [shoes.id])
})

test('an unsaved preview survives a partial save, but clearing a saved day never restores its draft', () => {
  const prior = { ...data, plan: {}, packing: [{ ...trip, checked: [tee.id, dress.id] }] }
  const partial = prunePacking({ ...prior, plan: { [saturday]: remix } }, prior)
  assert.deepEqual(partial.packing?.[0].days, { [saturday]: remix.ids, [sunday]: evening.ids })
  const cleared = prunePacking({ ...partial, plan: {} }, partial)
  assert.deepEqual(cleared.packing, [{ ...trip, days: { [sunday]: evening.ids }, checked: [dress.id] }])
  assert.equal(prunePacking(removePieces(cleared, [boots.id]), cleared).packing, undefined)
})

test('overlapping suitcases keep separate checks and the exact saved range takes priority', () => {
  const longer = { ...trip, count: 3, days: { ...trip.days, [monday]: remix.ids }, checked: [boots.id] }
  const later = {
    ...trip,
    start: sunday,
    days: { [sunday]: evening.ids, [monday]: remix.ids },
    checked: [dress.id],
  }
  const prior = { ...data, packing: [longer, later, trip] }
  const focused = rememberTrip(prior, weekend, false)
  assert.deepEqual(focused.packing, [trip, longer, later])
  assert.deepEqual(rememberTrip(focused, later, false).packing, [later, trip, longer])
  assert.deepEqual(rememberTrip(focused, weekend, false).packing, focused.packing)
  assert.deepEqual(prior.packing, [longer, later, trip])
  const reset = { ...trip, checked: [] }
  const duplicates = prunePacking({ ...prior, packing: [reset, later, trip] }, prior)
  assert.deepEqual(duplicates.packing, [reset, later])
})

test('personal drafts can replace samples without inheriting their packing progress', () => {
  const sampleData = freshData()
  const sample = makeLook(
    sampleData.items.filter((p) => ['tee', 'jeans', 'sneakers'].includes(p.id)),
    'Everyday',
  )
  const demo = {
    ...trip,
    sample: true,
    checked: ['tee'],
    days: { [saturday]: sample.ids, [sunday]: sample.ids },
  }
  const prior = {
    ...data,
    items: [...data.items, ...sampleData.items],
    plan: { [saturday]: sample, [sunday]: sample },
    packing: [demo],
  }
  const draft = prunePacking({ ...prior, packing: [trip, demo] }, prior)
  assert.deepEqual(draft.packing, [trip, demo])
  const one = rememberTrip({ ...draft, plan: { [saturday]: casual, [sunday]: sample } }, weekend, false)
  assert.deepEqual(one.packing, [trip, { ...demo, days: { [sunday]: sample.ids } }])
  const both = rememberTrip({ ...one, plan: data.plan }, weekend, false)
  assert.deepEqual(both.packing, [trip])
  const fresh = rememberTrip({ ...prior, plan: data.plan }, weekend, false)
  assert.deepEqual(fresh.packing, [{ ...trip, checked: [] }])
})

test('broken references never create phantom dates or inflate packed counts', () => {
  for (const value of [
    null,
    { ...trip, start: '2027-02-29' },
    { ...trip, sample: undefined },
    { ...trip, checked: [23] },
    { ...trip, days: [] },
    { ...trip, days: { [sunday]: 'tee' } },
  ]) {
    assert.equal(validTrip(value as Trip), false)
  }
  const stale = {
    ...trip,
    checked: [tee.id, tee.id, boots.id, 'missing'],
    days: { [saturday]: [...casual.ids, tee.id], [sunday]: [boots.id, 'missing'], [monday]: remix.ids },
  }
  const prior = { ...data, plan: {} }
  const repaired = prunePacking({ ...prior, packing: [stale] }, prior)
  assert.deepEqual(repaired.packing, [{ ...trip, checked: [tee.id], days: { [saturday]: casual.ids } }])
  const broken = { ...casual, ids: [tee.id, 'missing'] }
  const missing = prunePacking({ ...repaired, plan: { [saturday]: broken } }, repaired)
  assert.equal(missing.packing, undefined)
})

test('other things are tidied, never repeated, and stay with the trip', () => {
  const extras = addExtras([{ name: 'Charger', packed: true }], ' charger, travel  book;\n, Passport')
  assert.deepEqual(extras, [
    { name: 'Charger', packed: true },
    { name: 'Travel book', packed: false },
    { name: 'Passport', packed: false },
  ])
  const prior = { ...data, packing: [{ ...trip, extras }] }
  const kept = prunePacking({ ...prior, plan: { ...data.plan, [saturday]: remix } }, prior)
  assert.deepEqual(kept.packing?.[0].extras, extras)
  assert.deepEqual(restoreWardrobe(JSON.parse(JSON.stringify(prior))).packing, prior.packing)
  const broken = { ...data, packing: [{ ...trip, extras: [{ name: 'Charger' }] }] }
  assert.throws(() => restoreWardrobe(JSON.parse(JSON.stringify(broken))))
  assert.equal(
    packingText('Mar 27 – 28', [{ name: 'White T-shirt', packed: true }], extras.slice(1, 2)),
    'Packing list · Mar 27 – 28\n✓ White T-shirt\n\nOther things\n○ Travel book',
  )
})

test('ideas for other things follow the clothes in the suitcase', () => {
  const piece = (template: string, name: string) => ({ ...basicPiece(template, 'Black', name), name })
  const always = ['Underwear', 'Toiletries', 'Charger', 'Passport']
  assert.deepEqual(extraIdeas([piece('jeans', 'Black jeans')]), always)
  assert.deepEqual(extraIdeas([piece('utility', 'Black parka'), piece('satin', 'Midi skirt')]), [
    'Gloves',
    'Warm tights',
    ...always,
  ])
  assert.deepEqual(extraIdeas([piece('pants', 'Black shorts'), piece('trench', 'Raincoat')]), [
    'Swimwear',
    'Sunscreen',
    'Umbrella',
    ...always,
  ])
  const jeans = [piece('jeans', 'Black jeans')]
  const day = (temp: number, condition: Weather['condition']) => ({ temp, condition })
  assert.deepEqual(extraIdeas(jeans, [day(18, 'Cloudy')]), always)
  assert.deepEqual(extraIdeas(jeans, [day(32, 'Sunny')]), ['Swimwear', 'Sunscreen', ...always])
  assert.deepEqual(extraIdeas(jeans, [day(0, 'Rainy')]), ['Gloves', 'Umbrella', ...always])
})
