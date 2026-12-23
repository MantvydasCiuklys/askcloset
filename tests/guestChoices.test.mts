import assert from 'node:assert/strict'
import { test } from 'node:test'
import { basicPiece } from '../src/basics.ts'
import { closetList } from '../src/closetList.ts'
import { addGuestSelections, decodeGuestCatalog, guestOptions } from '../src/guestChoices.ts'
import { freshData, makeLook, type Data } from '../src/stylist.ts'

const pieces = [
  basicPiece('tee', 'White', 'guest-tee'),
  basicPiece('jeans', 'Blue', 'guest-jeans'),
  basicPiece('sneakers', 'White', 'guest-sneakers'),
]
const look = makeLook(pieces, 'Work')
const ids = look.ids
const guest: Data = {
  ...freshData(),
  items: pieces,
  plan: {
    '2026-12-17': look,
    '2026-12-20': { ...look, title: 'Private title' },
    '2026-12-21': look,
    'not a day': look,
  },
  worn: [
    { date: '2026-12-16', ids, occasion: 'Work' },
    { date: '2026-12-16', ids: [...ids].reverse(), occasion: 'Work' },
    { date: '2026-12-15', ids: ['guest-tee', 'unknown'], occasion: 'Work' },
    { date: '2026-12-14', ids: ['guest-tee'], occasion: 'Everyday' },
  ],
}
const source = decodeGuestCatalog(JSON.stringify(guest))!
const account: Data = { ...freshData(), items: [], plan: {} }
const today = '2026-12-18'

test('days need every piece, a valid date and an open day in the account', () => {
  const own = basicPiece('dress', 'Black', 'own')
  const busy = { ...account, plan: { '2026-12-21': makeLook([own], 'Evening') } }
  const options = guestOptions(source, busy, today)
  assert.deepEqual(
    options.plan.map((day) => day.date),
    ['2026-12-20'],
  )
  assert.deepEqual(
    options.worn.map((day) => day.date),
    ['2026-12-16', '2026-12-14'],
  )
})

test('chosen days follow the pieces that come along and carry no text', () => {
  let next = 0
  const keys = guestOptions(source, account, today).pieces
  const add = (picked: string[]) =>
    addGuestSelections(account, source, new Set(picked), () => 'new-' + next++)
  const tee = keys.find((key) => key.startsWith('tee'))!
  assert.deepEqual(
    add([tee, 'days:worn', 'days:plan'])!.next.worn?.map((wear) => wear.date),
    ['2026-12-14'],
  )

  const result = add([...keys, 'days:worn'])!
  assert.equal(result.next.worn?.length, 2)
  assert.deepEqual(result.next.plan, {})
  assert.ok(!JSON.stringify(result.next).includes('Private title'))

  // Bringing the history a second time adds nothing.
  assert.equal(guestOptions(source, result.next, today).worn.length, 0)
})

test('pieces in any color come along under the type the guest gave them', () => {
  const listed = closetList('black sneakers, navy puffer jacket, navy jacket').rows
  const items = listed.map((row, i) => ({ ...row.piece!, id: 'g' + i }))
  // A nickname stays behind, like any other free text.
  items[2].name = 'Jacket from Jonas'
  const from = decodeGuestCatalog(JSON.stringify({ ...guest, items, plan: {}, worn: [] }))!
  const keys = guestOptions(from, account, today).pieces
  let next = 0
  const { items: added } = addGuestSelections(account, from, new Set(keys), () => 'n' + next++)!.next
  assert.deepEqual(added.map((p) => p.name).sort(), [
    'Black sneakers',
    'Navy jacket',
    'Navy puffer jacket',
  ])
})
