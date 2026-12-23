import { test } from 'node:test'
import assert from 'node:assert/strict'
import { itemOutfits, lossesWith } from '../src/itemOutfits.ts'
import { freshData, type Look } from '../src/stylist.ts'

const look = (title: string, ...ids: string[]): Look => ({ title, ids, story: '', occasion: 'Work' })

test('a piece lists upcoming plans by day, then saved looks, each combination once', () => {
  const data = freshData()
  const office = look('Office', 'shirt', 'pants', 'loafers')
  const denim = look('Denim', 'shirt', 'jeans', 'sneakers')
  const past = look('Past', 'shirt', 'cream', 'loafers')
  data.saved = [denim, look('Reordered', 'loafers', 'pants', 'shirt'), look('Other', 'tee', 'jeans')]
  data.plan = { '2026-12-25': office, '2026-12-20': past, '2026-12-23': office }
  assert.deepEqual(itemOutfits(data, 'shirt', '2026-12-22'), [
    { look: office, day: '2026-12-23' },
    { look: denim },
  ])
})

test('a look with a removed piece is left out', () => {
  const data = freshData()
  data.saved = [look('Broken', 'shirt', 'gone')]
  assert.deepEqual(itemOutfits(data, 'shirt', '2026-12-22'), [])
})

test('a look that uses several of the pieces counts once', () => {
  const data = freshData()
  data.saved = [look('Denim', 'shirt', 'jeans', 'sneakers'), look('Other', 'tee', 'pants')]
  assert.equal(lossesWith(data, ['shirt', 'jeans'], '2026-12-22').saved, 1)
  assert.equal(lossesWith(data, ['shirt', 'tee'], '2026-12-22').saved, 2)
})
