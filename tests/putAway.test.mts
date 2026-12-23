import test from 'node:test'
import assert from 'node:assert/strict'
import { basicPiece } from '../src/basics.ts'
import { replacements } from '../src/lookSwap.ts'
import { checkPurchase } from '../src/purchase.ts'
import { freshData, makeLook, recommend, stylingItems, type Data } from '../src/stylist.ts'
import { setStored } from '../src/wardrobeEdits.ts'
import { browseWardrobe } from '../src/wardrobeFilters.ts'
import { planWeek } from '../src/weekPlan.ts'

const tee = basicPiece('tee', 'White', 'my-tee')
const shirt = basicPiece('shirt', 'Light blue', 'my-shirt')
const jeans = basicPiece('jeans', 'Blue', 'my-jeans')
const shoes = basicPiece('sneakers', 'White', 'my-shoes')
const items = [tee, shirt, jeans, shoes]
const look = makeLook([tee, jeans, shoes], 'Everyday')
const data: Data = { ...freshData(), items, saved: [look], plan: { '2027-03-28': look } }
const away = setStored(data, [tee.id], true)
const day = '2027-03-29'

test('a piece that is put away stays owned but leaves every new outfit', () => {
  const uses = (looks: { ids: string[] }[]) => looks.some((l) => l.ids.includes(tee.id))
  assert.ok(uses(recommend(data, 'Any style', undefined, 0, day)))
  const looks = recommend(away, 'Any style', undefined, 0, day)
  assert.ok(looks.length && !uses(looks))
  assert.deepEqual(away.saved, data.saved)
  assert.ok(!replacements(away.items, makeLook([shirt, jeans, shoes], 'Everyday'), shirt).length)
  // Asking for the piece itself still styles it.
  assert.ok(stylingItems(away.items, tee.id).some((p) => p.id === tee.id))
  assert.equal(setStored(away, [tee.id], false).items[0].stored, undefined)
})

test('a plan made before keeps its piece, and new days do without it', () => {
  const plan = planWeek(away, [
    { date: '2027-03-28', occasion: 'Everyday' },
    { date: day, occasion: 'Everyday' },
  ])
  assert.deepEqual(plan.days[0].look?.ids, look.ids)
  assert.ok(plan.days[1].look && !plan.days[1].look.ids.includes(tee.id))
})

test('clothes come back clean, and a shop check knows they are owned', () => {
  const washing = { ...data, items: items.map((p) => (p === tee ? { ...p, laundry: true } : p)) }
  assert.equal(setStored(washing, [tee.id], true).items[0].laundry, undefined)
  const find = basicPiece('tee', 'White', 'find')
  const found = checkPurchase(find, away, away.items)
  assert.ok(found.similar.some((s) => s.piece.id === tee.id))
  const skirt = checkPurchase(basicPiece('jeans', 'Black', 'find'), away, away.items)
  assert.ok(!skirt.ideas.some((idea) => idea.items.some((p) => p.id === tee.id)))
})

test('browsing lists clothes that are put away last, or on their own', () => {
  const names = (filters = {}) => browseWardrobe(away.items, 'All', '', filters).map((p) => p.id)
  assert.deepEqual(names(), [shirt.id, jeans.id, shoes.id, tee.id])
  assert.deepEqual(names({ availability: 'Put away' }), [tee.id])
  assert.ok(!names({ availability: 'Ready to wear' }).includes(tee.id))
})
