import { test } from 'node:test'
import assert from 'node:assert/strict'
import { startPage } from '../src/startPage.ts'
import { freshData } from '../src/stylist.ts'
import { checkPurchase, examples } from '../src/purchase.ts'

test('the guide opens a real example at the chosen occasion without touching a closet', () => {
  const data = freshData()
  const before = structuredClone(data)
  const launch = startPage('?example=cherry&occasion=Date+night', data)
  assert.ok(launch && 'session' in launch && launch.session.example)
  const { index, page } = launch.session
  assert.equal(examples[index].id, 'cherry')
  assert.equal(checkPurchase(examples[index], data, data.items).ideas[page!].occasion, 'Date night')
  assert.deepEqual(data, before)
  assert.deepEqual(startPage('?start=basics', data), { basics: true })
  assert.equal(startPage('?example=missing', data), undefined)
  assert.equal(startPage('?start=photo', data), undefined)
})

test('use the current wardrobe without adding back samples or sending an external URL', () => {
  const data = freshData()
  const jeans = data.items.find((item) => item.id === 'jeans')!
  data.items.push({ ...jeans, id: 'personal', template: jeans.id })
  assert.deepEqual(startPage('?example=cherry&occasion=Date+night', data), {
    session: { index: 0, example: true },
  })
  data.items = []
  assert.deepEqual(startPage('?example=cherry&occasion=Work', data), {
    session: { index: 0, example: true },
  })
  assert.equal(data.items.length, 0)
  assert.deepEqual(startPage('?url=https%3A%2F%2Fshop.example%2Fbag&start=basics', data), {
    session: { index: 0, shared: 'https://shop.example/bag' },
  })
})
