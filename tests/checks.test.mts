import assert from 'node:assert/strict'
import { test } from 'node:test'
import { examples } from '../src/purchase.ts'
import {
  openCheck,
  switchCheck,
  forgetChecks,
  orderedChecks,
  personalChecks,
  checkId,
  resumeSaved,
  changePrice,
  asEntry,
  hasFindChanges,
  type Session,
  type Check,
} from '../src/checks.ts'

function shot(id: string): Check {
  return {
    check: { piece: { ...examples[0], id, photo: id }, original: 'frame-' + id },
    url: 'https://example.test/' + id,
    focus: 'feature',
    samples: true,
    page: 1,
  }
}
const ids = (s: Session) => orderedChecks(s).map(checkId)
const start = openCheck({ index: 2, shared: 'text' }, shot('a'))
const two = openCheck(start, shot('b'))

test('store checks retain edits, URLs, crops and positions without embedding the previous session', () => {
  const edit = switchCheck(two, 'a')
  assert.deepEqual(ids(edit), ['a', 'b'])
  assert.equal(edit.check?.original, 'frame-a')
  assert.equal(edit.shared, undefined)
  assert.equal(edit.url, shot('a').url)
  const again = switchCheck(switchCheck({ ...edit, page: 4, focus: 'both' }, 'b'), 'a')
  assert.equal(again.page, 4)
  assert.equal(again.focus, 'both')
  assert.equal(again.others?.[0].page, 1)
  assert.equal('others' in again.others![0], false)
  assert.deepEqual(ids(two), ['a', 'b'])
  const mine = personalChecks(again)
  assert.ok(orderedChecks(mine).every((o) => !o.samples && !o.page))
})

test('removing or buying a check releases its frame and selects a remaining check', () => {
  const pick = forgetChecks(two, ['b'])
  assert.deepEqual(ids(pick), ['a'])
  assert.equal(pick.check?.piece.id, 'a')
  assert.deepEqual(ids(forgetChecks(two, ['a', 'b'])), [])
  assert.equal(forgetChecks(two, ['a', 'b']).index, 2)
  assert.equal(forgetChecks(two, ['a']).position, 0)
})
test('new checks are bounded, stay in input order and retain the current check for comparison', () => {
  const four = openCheck(openCheck(two, shot('c')), shot('d'))
  assert.deepEqual(ids(openCheck(four, shot('e'))), ['b', 'c', 'd', 'e'])
  const five = openCheck(switchCheck(four, 'a'), shot('e'))
  assert.deepEqual(ids(five), ['a', 'c', 'd', 'e'])
  assert.equal(five.check?.piece.id, 'e')
  assert.deepEqual(ids(openCheck(five, shot('c'))), ids(five))
  assert.equal(switchCheck(five, 'absent'), five)
})
test('sample checks stay separate, prices follow their photo and saved metadata wins', () => {
  const priced = changePrice(changePrice(two, 'a', 3770), 'b', 2599)
  const sample = resumeSaved(priced, { piece: examples[1], status: 'wish', date: 2 }, 1)
  assert.deepEqual(ids(sample), ['a', 'b'])
  assert.equal(sample.check, undefined)
  const a = switchCheck(sample, 'a')
  assert.equal(a.priceCents, 3770)
  assert.equal(asEntry(a.others![0], []).priceCents, 2599)
  const record = { status: 'wish' as const, date: 1, piece: shot('a').check.piece, priceCents: 3290 }
  const saved = resumeSaved(a, record, -1)
  assert.deepEqual(ids(saved), ['a', 'b'])
  assert.equal(asEntry(orderedChecks(saved)[0], [record]).priceCents, 3290)
})

test('saved find edits remain drafts until their price and details match the saved entry', () => {
  const row = shot('one')
  const saved = { piece: row.check.piece, date: 1, status: 'wish' as const, priceCents: 5000 }
  assert.equal(hasFindChanges({ ...row, page: 4, samples: !row.samples }, saved), false)
  assert.equal(hasFindChanges({ ...row, priceCents: null }, saved), true)
  assert.equal(hasFindChanges({ ...row, priceCents: 5000 }, saved), false)
  const check = { ...row.check, piece: { ...row.check.piece, color: 'Pink' } }
  assert.equal(hasFindChanges({ check }, saved), true)
  assert.equal(hasFindChanges({ check }, { ...saved, piece: check.piece }), false)
  assert.equal(hasFindChanges({ check: { ...row.check, pendingModel: 'scan' } }, saved), true)
  assert.equal(hasFindChanges(shot('another'), saved), false)
})
