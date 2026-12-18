import test from 'node:test'
import assert from 'node:assert/strict'
import { wearEstimate } from '../src/wearEstimate.ts'
import { openCheck, orderedChecks, switchCheck, asEntry, changePrice } from '../src/checks.ts'
import { basicPiece } from '../src/basics.ts'

test('the wear calculator never assumes a price, count or number of wears from outfit coverage', () => {
  assert.equal(wearEstimate('', '').amount, undefined)
  assert.equal(wearEstimate('99', '').amount, undefined)
  assert.equal(wearEstimate('', '3').amount, undefined)
  assert.equal(wearEstimate(' 39,95 ', '3').amount, '€13.32')
  assert.equal(wearEstimate('19.99', '2').amount, '€10.00')
  assert.equal(wearEstimate('0', '20').amount, '€0.00')
  assert.equal(wearEstimate('0.01', '300').amount, '< €0.01')
  for (const entry of ['1.5', '2e3', '1/2', '-2', '0', '00', '100000'])
    assert.ok(wearEstimate('75', entry).error)
  for (const entry of ['€', 'NaN', '-12', '80.3499', '2e3']) assert.ok(wearEstimate(entry, '10').error)
})

test('temporary wear scenarios stay with the correct find and never create history records', () => {
  const entry = (id: string) => ({ piece: basicPiece('tee', 'White', id), original: '' })
  const first = openCheck({ index: 0 }, { check: entry('first'), priceCents: 3600, estimatedWears: 12 })
  const second = openCheck(first, { check: entry('second'), priceCents: 10000 })
  const back = switchCheck(changePrice(second, 'first', 4200), 'first')
  assert.equal(second.estimatedWears, undefined)
  assert.equal(back.estimatedWears, 12)
  const persisted = asEntry(orderedChecks(back)[0], [])
  assert.equal(persisted.priceCents, 4200)
  assert.equal('estimatedWears' in persisted, false)
})
