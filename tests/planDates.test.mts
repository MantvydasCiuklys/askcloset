import test from 'node:test'
import assert from 'node:assert/strict'
import {
  dayLabel,
  daysFrom,
  initialPlanDate,
  neededFor,
  swapLocks,
  targetStatus,
  upcoming,
} from '../src/planDates.ts'
import type { Look } from '../src/stylist.ts'

const outfit: Look = {
  ids: ['tee', 'pants', 'shoes'],
  title: 'Classic',
  occasion: 'Everyday',
  story: '',
}
const other = { ...outfit, ids: ['dress', 'shoes'] }
const plan = { '2026-12-30': outfit, '2026-12-31': other }

test('planning another day skips occupied dates and crosses the year in local time', () => {
  assert.equal(initialPlanDate(plan, outfit, '2026-12-29'), '2026-12-29')
  assert.equal(initialPlanDate(plan, outfit, '2026-12-29', '2026-12-30'), '2027-01-01')
  assert.equal(initialPlanDate(plan, outfit, '2026-12-30'), '2027-01-01')
  assert.equal(initialPlanDate(plan, outfit, '2027-02-01', '2026-12-30'), '2027-02-01')
  assert.equal(dayLabel('2027-01-01'), 'Fri, Jan 1')
  assert.deepEqual(daysFrom('2027-03-27', 3), ['2027-03-27', '2027-03-28', '2027-03-29'])
})

test('browsing to another month suspends confirmation until a visible day is picked', () => {
  assert.equal(targetStatus(plan, outfit, '2026-12-31', '2027-01'), 'choose')
  assert.equal(targetStatus(plan, outfit, '2026-12-30', '2026-12'), 'same')
  assert.equal(targetStatus(plan, outfit, '2026-12-31', '2026-12'), 'replace')
  assert.equal(targetStatus(plan, outfit, '2027-01-02', '2027-01'), 'open')
})

test('pins and locks follow only the swapped garment without importing unrelated constraints', () => {
  assert.deepEqual(swapLocks(outfit, 'shoes', 'boots', 'tee', ['pants', 'dress']), {
    fixed: 'tee',
    kept: ['pants'],
  })
  assert.deepEqual(swapLocks(outfit, 'tee', 'shirt', 'tee', ['pants']), {
    fixed: 'shirt',
    kept: ['pants'],
  })
  assert.deepEqual(swapLocks(outfit, 'pants', 'jeans', 'dress', ['tee', 'pants']), {
    fixed: undefined,
    kept: ['tee', 'jeans'],
  })
})

test('what is ahead joins plans and notes by day, and leaves out the past', () => {
  const notes = { '2026-12-29': 'Over', '2026-12-31': 'Party', '2027-01-02': 'Train' }
  assert.deepEqual(upcoming({ plan, notes }, '2026-12-30'), [
    { date: '2026-12-30', look: outfit, note: undefined },
    { date: '2026-12-31', look: other, note: 'Party' },
    { date: '2027-01-02', look: undefined, note: 'Train' },
  ])
  assert.deepEqual(upcoming({ plan: {} }, '2026-12-30'), [])
})

test('a piece is needed for its next plan, never for one that is over', () => {
  assert.deepEqual(Object.fromEntries(neededFor({ plan }, '2026-12-30')), {
    tee: '2026-12-30',
    pants: '2026-12-30',
    shoes: '2026-12-30',
    dress: '2026-12-31',
  })
  assert.deepEqual([...neededFor({ plan }, '2026-12-31').keys()], ['dress', 'shoes'])
})
