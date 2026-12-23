import test from 'node:test'
import assert from 'node:assert/strict'
import { basicPiece } from '../src/basics.ts'
import { freshData, makeLook, removePieces, type Data, type Wear } from '../src/stylist.ts'
import {
  lastWorn,
  outfitWears,
  pieceWorn,
  compactWears,
  costPerWear,
  updateWears,
  wasWorn,
  wearDate,
  wearKey,
  wearOf,
  wearStats,
  wearStatus,
  wornLook,
} from '../src/wear.ts'

const tee = basicPiece('tee', 'White', 'tee1')
const jeans = basicPiece('jeans', 'Blue', 'jeans1')
const shoes = basicPiece('sneakers', 'White', 'shoes1')
const boots = basicPiece('boots', 'Black', 'boots1')
const bag = basicPiece('blackbag', 'Black', 'bag1')
const dress = basicPiece('dress', 'Black', 'dress1')
const look = makeLook([tee, jeans, shoes], 'Everyday')
const day = '2027-03-28'
const previous = '2027-03-27'
const worn: Wear = wearOf(look, day)
const data: Data = { ...freshData(), items: [tee, jeans, shoes, boots, bag, dress] }

test('deleting shoes coalesces identical remnants while preserving each distinct local day', () => {
  const withBoots = wearOf(makeLook([boots, jeans, tee], 'Work'), day)
  const earlier = wearOf(look, previous)
  const original = { ...data, worn: [withBoots, worn, earlier], saved: [look], plan: { [day]: look } }
  const modified = removePieces(original, [boots.id, shoes.id])
  assert.deepEqual(modified.worn, [
    { date: day, occasion: 'Work', ids: [jeans.id, tee.id] },
    { date: previous, occasion: 'Everyday', ids: [tee.id, jeans.id] },
  ])
  assert.equal(daysWorn(modified, tee.id), 2)
  assert.deepEqual(modified.saved, [])
  assert.deepEqual(modified.plan, {})
  assert.deepEqual(original.worn[0].ids, [boots.id, jeans.id, tee.id])
  assert.deepEqual(removePieces(modified, [jeans.id, tee.id]).worn, [])
})

function daysWorn(d: Data, id: string) {
  return wearStats(d.worn).get(id)?.days
}

test('accessory removal keeps a full look and a second outfit for that day', () => {
  const a = wearOf(makeLook([tee, jeans, shoes, bag], 'Everyday'), day)
  const b = wearOf(makeLook([dress, shoes, bag], 'Evening'), day)
  const next = removePieces({ ...data, worn: [a, b] }, [bag.id])
  assert.equal(next.worn?.length, 2)
  assert.equal(daysWorn(next, shoes.id), 1)
  assert.equal(daysWorn(next, bag.id), undefined)
  assert.deepEqual(next.worn?.[0], worn)
  assert.deepEqual(updateWears(next, worn, true).worn, [{ ...b, ids: [dress.id, shoes.id] }])
})

test('old duplicate and stale IDs project to the same removable wear without retaining snapshots', () => {
  const legacy = {
    ...data,
    worn: [
      { ...worn, ids: ['missing', tee.id, jeans.id, shoes.id, tee.id], title: 'old photo' },
      { ...worn, ids: [shoes.id, jeans.id, tee.id] },
      { ...worn, ids: ['missing'] },
      wearOf(look, previous),
    ],
  }
  const visible = compactWears(legacy.worn, (id) => data.items.some((p) => p.id === id))
  assert.deepEqual(visible, [worn, wearOf(look, previous)])
  assert.equal(legacy.worn.length, 4)
  assert.equal(wasWorn({ ...legacy, worn: [legacy.worn[0]] }, worn), true)
  assert.equal(wasWorn({ ...legacy, worn: [{ ...worn, ids: [...worn.ids, bag.id] }] }, worn), false)
  assert.deepEqual(updateWears(data, legacy.worn[0], false).worn, [worn])
  assert.deepEqual(updateWears(legacy, visible[0], true).worn, [wearOf(look, previous)])
  assert.deepEqual(removePieces(legacy, [bag.id]).worn, visible)
})

test('wear identity includes the calendar date and distinct garment IDs regardless of ordering', () => {
  const reversed = { ...worn, ids: [shoes.id, tee.id, jeans.id, tee.id] }
  assert.equal(wearKey(reversed), wearKey(worn))
  assert.notEqual(wearKey({ ...worn, ids: ['a|b', 'c'] }), wearKey({ ...worn, ids: ['a', 'b|c'] }))
  const next = updateWears(data, worn, false)
  assert.equal(wasWorn(next, reversed), true)
  assert.equal(wasWorn(next, wearOf(look, previous)), false)
  assert.equal(updateWears(next, worn, false).worn?.length, 1)
  assert.deepEqual(Object.keys(worn).sort(), ['date', 'ids', 'occasion'])
})

test('only clean complete combinations open the full planning controls', () => {
  assert.equal(wearStatus([tee, jeans, shoes]), 'ready')
  assert.equal(wearStatus([dress, boots]), 'ready')
  assert.equal(wearStatus([tee, jeans, bag]), 'partial')
  assert.equal(wearStatus([dress]), 'partial')
  assert.equal(wearStatus([shoes]), 'partial')
  assert.equal(wearStatus([{ ...boots, laundry: true }, dress]), 'laundry')
})

test('date labels respect local dates, daylight saving changes and prior years', () => {
  assert.deepEqual(wearDate('2026-12-31', '2027-01-01'), {
    relative: 'Yesterday',
    calendar: 'Dec 31, 2026',
  })
  assert.equal(wearDate(day, day).relative, 'Today')
  assert.equal(wearDate(day, '2027-03-29').relative, 'Yesterday')
  assert.equal(wearDate('2027-10-31', '2027-11-01').relative, 'Yesterday')
  assert.equal(wearDate('2027-03-26', day).relative, undefined)
  assert.equal(wearStats([worn], '2027-03-29').get(tee.id)?.gap, 1)
})

test('wear cost uses paid cents per unique day, without inventing unknown prices', () => {
  const history = [worn, wearOf(makeLook([dress, shoes], 'Evening'), day), wearOf(look, previous)]
  const days = wearStats(history).get(shoes.id)!.days
  assert.equal(days, 2)
  const purchase = { piece: shoes, status: 'bought' as const, priceCents: 1901, date: 1 }
  const paid = { ...data, shopping: [purchase] }
  assert.equal(costPerWear(paid, shoes.id, days), 951)
  assert.equal(costPerWear(paid, shoes.id, 0), undefined)
  assert.equal(costPerWear(paid, jeans.id, days), undefined)
  assert.equal(
    costPerWear({ ...data, shopping: [{ ...purchase, status: 'wish' }] }, shoes.id, days),
    undefined,
  )
  assert.equal(costPerWear({ ...data, shopping: [{ ...purchase, priceCents: 0 }] }, shoes.id, days), 0)
  // A price on the piece itself counts, unless a purchase already speaks for it.
  const items = data.items.map((p) => (p.id === shoes.id ? { ...p, paidCents: 3000 } : p))
  assert.equal(costPerWear({ ...data, items }, shoes.id, days), 1500)
  assert.equal(costPerWear({ ...paid, items }, shoes.id, days), 951)
})

test('a wear takes the name of its outfit and keeps the occasion it was worn for', () => {
  const saved = { ...look, title: 'Friday uniform', named: true }
  assert.equal(wornLook(data, worn).title, look.title)
  assert.equal(wornLook({ ...data, saved: [saved] }, worn), saved)
  const work = wornLook({ ...data, saved: [saved] }, { ...worn, occasion: 'Work' })
  assert.equal(work.title, 'Friday uniform')
  assert.equal(work.occasion, 'Work')
  const planned = { ...look, title: 'First day', named: true }
  assert.equal(wornLook({ ...data, saved: [saved], plan: { [day]: planned } }, worn), planned)
  assert.equal(wornLook({ ...data, plan: { [previous]: planned } }, worn).title, look.title)
})

test('an outfit counts the days it was worn whole, in any order of its pieces', () => {
  const wears: Wear[] = [
    { date: '2026-12-10', ids: ['a', 'b', 'c'], occasion: 'Work' },
    { date: '2026-12-04', ids: ['c', 'b', 'a'], occasion: 'Everyday' },
    { date: '2026-12-04', ids: ['a', 'b', 'c'], occasion: 'Work' },
    { date: '2026-12-11', ids: ['a', 'b'], occasion: 'Work' },
    { date: '2026-12-30', ids: ['a', 'b', 'c'], occasion: 'Work' },
  ]
  const data = { ...freshData(), worn: wears }
  const look = { ids: ['b', 'a', 'c'] }
  assert.deepEqual(outfitWears(data, look, '2026-12-18'), { days: 2, latest: '2026-12-10' })
  assert.deepEqual(outfitWears(freshData(), look, '2026-12-18'), { days: 0, latest: undefined })
  assert.equal(lastWorn(data, look, '2026-12-18'), 'Worn Dec 10')
  assert.equal(lastWorn(data, look, '2026-12-11'), 'Worn yesterday')
  assert.equal(lastWorn(freshData(), look, '2026-12-18'), undefined)
})

test('a piece says how much it is worn, and nothing before its first wear', () => {
  const data = freshData()
  data.worn = [
    { date: '2026-12-10', ids: ['tee'] },
    { date: '2026-12-16', ids: ['tee', 'jeans'] },
    { date: '2026-12-22', ids: ['jeans'] },
  ]
  assert.equal(pieceWorn(data, 'tee', '2026-12-22'), 'Worn 2 days, last Dec 16')
  assert.equal(pieceWorn(data, 'jeans', '2026-12-23'), 'Worn 2 days, last yesterday')
  assert.equal(pieceWorn(data, 'shirt', '2026-12-22'), undefined)
})
