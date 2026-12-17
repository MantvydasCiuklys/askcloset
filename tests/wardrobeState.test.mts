import { test } from 'node:test'
import assert from 'node:assert/strict'
import { restoreGuestState } from '../src/guestState.ts'
import { restoreWardrobe } from '../src/wardrobeState.ts'
import { freshData } from '../src/stylist.ts'

test('older empty wardrobes remain empty and partial sample and template data can be used', () => {
  for (const guest of [true, false]) {
    const restored = restoreWardrobe({ items: [] }, guest)
    assert.deepEqual(restored, { ...freshData(), items: [] })
    const older = restoreWardrobe(
      {
        items: [{ id: 'breton' }, { id: 'own', template: 'tee', color: 'Black' }],
        saved: [{ ids: ['own'] }],
        plan: { '2026-03-16': { ids: ['breton'] } },
        weather: { temp: 0 },
      },
      guest,
    )
    assert.deepEqual(older.items[0], freshData().items[0])
    assert.equal(older.items[1].name, 'Black T-shirt')
    assert.equal(older.items[1].category, 'Tops')
    assert.deepEqual(older.saved[0], {
      ids: ['own'],
      title: 'Saved outfit',
      story: '',
      occasion: 'Everyday',
    })
    assert.deepEqual(older.plan['2026-03-16'].ids, ['breton'])
    assert.deepEqual(older.weather, { temp: 0, condition: 'Partly cloudy' })
  }
})

test('partial member snapshots restore personal garments and retain shopping and scan details', () => {
  const personal = {
    id: 'mine',
    name: 'Black jacket',
    category: 'Outerwear',
    color: 'Black',
    photo: 'existing-id',
    modelId: 'existing-model',
    scanAppearance: { front: 'front', back: 'back' },
    visual: [0.24, 0.53, 0.8],
    appearance: 'descriptor',
    extension: { keep: true },
  }
  const supplied = {
    items: [personal],
    shopping: [{ piece: structuredClone(personal), date: 42, status: 'bought', helpful: false }],
  }
  const restored = restoreWardrobe(structuredClone(supplied))
  const expected = { ...personal, material: '', style: 'Any style' }
  assert.deepEqual(restored.items, [expected])
  assert.deepEqual(restored.shopping, [{ ...supplied.shopping[0], piece: expected }])
  assert.deepEqual(restored.saved, [])
  assert.deepEqual(restored.ratings, {})
  assert.deepEqual(restored.plan, {})
})

test('guest storage rejects all private media in both a wardrobe and a shopping entry', () => {
  const guest = { items: [{ id: 'shirt' }] }
  assert.equal(
    JSON.parse(restoreGuestState(JSON.stringify(guest))).items[0].name,
    'Striped Oxford shirt',
  )
  for (const details of [
    { photo: 'photo-id' },
    { modelId: 'scan-id' },
    { appearance: 'a' },
    { visual: [] },
    { scanAppearance: { front: 'descriptor' } },
  ]) {
    const piece = { id: 'shirt', ...details }
    const shopping = [{ piece, date: 0, status: 'wish' }]
    for (const data of [{ items: [piece] }, { items: [], shopping }])
      assert.throws(() => restoreGuestState(JSON.stringify(data)), /Invalid wardrobe/)
  }
})

test('malformed nested collections and media are rejected without silently dropping records', () => {
  for (const malformed of [
    { items: null },
    { items: [null] },
    { items: [{ id: 'unknown' }] },
    { items: [{ id: 'shirt', photo: {} }] },
    { items: [{ id: 'shirt', visual: ['invalid'] }] },
    { items: [{ id: 'shirt', scanAppearance: { back: 'only' } }] },
    { ratings: { key: 'like' } },
    { weather: { temp: 'warm' } },
    { preference: [] },
    { saved: 'wrong' },
    { saved: [{ ids: [42] }] },
    { plan: { tomorrow: {} } },
    { worn: [{ ids: ['shirt'], date: 'invalid' }] },
    { shopping: [{ status: 'wish', date: 12, piece: null }] },
    { packing: [{ start: '2026-10-10', count: 2, checked: [], days: { d: 'shirt' } }] },
    { snapshot: '{ "items": [] }' },
  ]) {
    assert.throws(() => restoreWardrobe({ items: [], ...malformed }), /Invalid wardrobe/)
  }
})
