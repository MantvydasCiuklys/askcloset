import assert from 'node:assert/strict'
import test from 'node:test'
import { unloggedYesterday } from '../src/missedWear.ts'
import { basicPiece } from '../src/basics.ts'
import { freshData, type Data, type Look } from '../src/stylist.ts'

const today = '2027-04-10'
const items = [basicPiece('tee', 'White', 'a'), basicPiece('jeans', 'Blue', 'b')]
const look: Look = { ids: ['a', 'b'], occasion: 'Work', title: 'Plan', story: '' }
const data: Data = { ...freshData(), items }
const wear = (date: string) => ({ date, ids: ['a', 'b'], occasion: 'Work' as const })

test('yesterday’s plan is asked about until something is logged', () => {
  const planned = { ...data, plan: { '2027-04-09': look } }
  assert.deepEqual(unloggedYesterday(planned, today), { date: '2027-04-09', look })
  assert.equal(unloggedYesterday({ ...planned, worn: [wear('2027-04-09')] }, today), undefined)
  // A plan with a piece that is gone can't be confirmed.
  assert.equal(unloggedYesterday({ ...planned, items: items.slice(1) }, today), undefined)
})

test('without a plan, only someone who keeps a log is asked', () => {
  assert.equal(unloggedYesterday(data, today), undefined)
  const two = [wear('2027-04-08'), wear('2027-04-07')]
  assert.equal(unloggedYesterday({ ...data, worn: two }, today), undefined)
  const three = [...two, wear('2027-04-05')]
  assert.deepEqual(unloggedYesterday({ ...data, worn: three }, today), { date: '2027-04-09' })
  const old = [...two, wear('2027-03-01')]
  assert.equal(unloggedYesterday({ ...data, worn: old }, today), undefined)
})
