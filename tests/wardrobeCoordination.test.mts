import assert from 'node:assert/strict'
import { test } from 'node:test'
import { basicCatalog, basicPiece } from '../src/basics.ts'
import { isBoot, isRainBoot, isWinterBoot } from '../src/dailyRanking.ts'
import { completeOutfit } from '../src/outfitBase.ts'
import { freshData, keyFor, makeLook, partOf, recommend, type Data, type Piece } from '../src/stylist.ts'
import { planWeek, refreshDay } from '../src/weekPlan.ts'

const day = '2026-01-12'
const dates = [12, 13, 14, 15, 16, 17, 18].map((n) => ({
  date: '2026-01-' + n,
  occasion: 'Work' as const,
}))
const pieces = [
  ['oxford', 'White Oxford shirt', 'Tops', 'White', 'Classic', 'Cotton'],
  ['blouse', 'Cream silk blouse', 'Tops', 'Cream', 'Elegant', 'Silk'],
  ['hoodie', 'Gray hoodie', 'Tops', 'Gray', 'Sporty', 'Fleece'],
  ['trousers', 'Black tailored trousers', 'Bottoms', 'Black', 'Classic', 'Cotton'],
  ['joggers', 'Gray fleece joggers', 'Bottoms', 'Gray', 'Sporty', 'Fleece'],
  ['leggings', 'Black gym leggings', 'Bottoms', 'Black', 'Sporty', 'Nylon'],
  ['blazer', 'Navy fitted blazer', 'Outerwear', 'Navy', 'Classic', ''],
  ['loafers', 'Black loafers', 'Shoes', 'Black', 'Classic', 'Leather'],
  ['heels', 'Black high heels', 'Shoes', 'Black', 'Elegant', 'Leather'],
  ['sneakers', 'White sneakers', 'Shoes', 'White', 'Sporty', ''],
  ['tote', 'Tan canvas tote', 'Bags', 'Tan', 'Casual', 'Cotton'],
] as const

function closet(...ids: string[]): Data {
  const items: Piece[] = pieces
    .filter(([id]) => !ids.length || ids.includes(id))
    .map(([id, name, category, color, style, material]) => ({
      id,
      name,
      category,
      color,
      style,
      material,
      photo: 'photo-' + id,
    }))
  return { ...freshData(), firstDay: day, occasion: 'Work', items }
}
const picks = (data: Data, round = 0) => recommend(data, data.preference, undefined, round, day)

test('a mixed closet can fill Work, Evening and Date night without resorting to gym clothes for variety', () => {
  for (const occasion of ['Work', 'Evening', 'Date night'] as const) {
    const data = { ...closet(), occasion }
    const options = picks(data)
    assert.equal(options.length, 5)
    assert.ok(options.every((l) => l.ids.includes('trousers') && !l.ids.includes('hoodie')))
    assert.ok(options.every((l) => completeOutfit(partOf(data.items, l))))
  }
  const wet: Data = { ...closet(), weather: { temp: 9, condition: 'Rainy' } }
  const options = picks(wet)
  assert.ok(options.length)
  assert.ok(options.every((l) => l.ids.includes('blazer') && l.ids.includes('trousers')))
})

test('preferences can dress a weekend up or make a workday sporty', () => {
  const data = closet()
  const sporty = picks({ ...data, preference: 'Sporty' })[0]
  assert.ok(sporty.ids.includes('sneakers'))
  assert.ok(sporty.ids.some((id) => id === 'joggers' || id === 'leggings'))
  const weekend: Data = { ...data, occasion: 'Weekend' }
  const elegant = picks({ ...weekend, preference: 'Elegant' })[0]
  assert.ok(elegant.ids.includes('blouse') && elegant.ids.includes('trousers'))
  assert.ok(picks(weekend)[0].ids.includes('sneakers'))
})

test('a sparse closet keeps its active outfits and explicit combinations remain available', () => {
  const active = closet('hoodie', 'joggers', 'leggings', 'sneakers')
  assert.equal(picks(active).length, 2)
  const data = closet()
  const ids = ['blouse', 'joggers', 'heels']
  const lock = recommend(data, 'Any style', 'joggers', 0, day, ['heels', 'blouse'])
  assert.ok(lock.length && lock.every((l) => ids.every((id) => l.ids.includes(id))))
  const choice = makeLook(partOf(data.items, { ids }), 'Work', data.weather)
  const key = keyFor(choice)
  for (const preferred of [
    { ...data, saved: [choice] },
    { ...data, ratings: { [key]: 1 } },
  ]) {
    assert.ok([0, 1].flatMap((i) => picks(preferred, i)).some((l) => keyFor(l) === key))
  }
  data.items.find((p) => p.id === 'joggers')!.laundry = true
  assert.deepEqual(recommend(data, 'Any style', 'joggers', 0, day), [])
})

test('a week keeps the booked outfit, respects laundry and can rotate two shirts without gym bottoms', () => {
  const data = closet()
  const reserved = makeLook(partOf(data.items, { ids: ['hoodie', 'joggers', 'sneakers'] }), 'Work')
  data.plan[day] = reserved
  const original = structuredClone(data)
  for (const reuse of [false, true]) {
    const week = planWeek(data, dates, { reuse })
    const refreshed = refreshDay(data, week, dates[3].date)
    for (const { days } of [week, refreshed]) {
      assert.deepEqual(days[0].look, reserved)
      for (const [index, d] of days.slice(1).entries()) {
        assert.ok(d.look && d.look.ids.includes('trousers'))
        assert.ok(!d.look.ids.includes('hoodie'))
        const top = d.pieces.find((p) => p.category === 'Tops')!
        assert.ok(!days[index].look?.ids.includes(top.id))
      }
    }
  }
  assert.deepEqual(data, original)
  data.items.find((p) => p.id === 'sneakers')!.laundry = true
  const week = planWeek(data, dates)
  assert.equal(week.days[0].look, undefined)
  assert.match(week.days[0].hint!, /laundry/)
  assert.ok(!week.packed.some((p) => p.laundry))
})

test('when the week can accommodate it, start with the strongest daily choice', () => {
  const templates = ['tee', 'jeans', 'sneakers', 'shirt', 'pants', 'blazer', 'loafers', 'tote', 'hoops']
  const data = closet()
  data.items = templates.map((id) => {
    const entry = basicCatalog.find((b) => b.template === id)!
    return basicPiece(id, entry.color, 'my-' + id)
  })
  const week = planWeek(data, dates)
  assert.deepEqual(week.days[0].look, picks(data)[0])
  assert.equal(new Set(week.days.map((d) => keyFor(d.look!))).size, dates.length)
})

test('winter boots and rain boots are identified from the confirmed shoe category', () => {
  const shoe = closet('sneakers').items[0]
  const winter = { ...shoe, name: 'Insulated winter boots' }
  const rain = { ...shoe, name: 'Black wellies' }
  assert.ok(isBoot(winter) && isWinterBoot(winter) && !isRainBoot(winter))
  assert.ok(isBoot(rain) && isRainBoot(rain) && !isWinterBoot(rain))
  assert.ok(!isWinterBoot({ ...winter, category: 'Bags' }))
  assert.ok(!isRainBoot({ ...rain, category: 'Bottoms' }))
})
