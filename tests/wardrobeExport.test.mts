import assert from 'node:assert/strict'
import test from 'node:test'
import { basicPiece } from '../src/basics.ts'
import { freshData, type Data } from '../src/stylist.ts'
import { wardrobeTable } from '../src/wardrobeExport.ts'

test('the wardrobe table lists own clothes with price and wear', () => {
  const tee = { ...basicPiece('tee', 'White', 'a'), note: 'Arket, "M"', paidCents: 2000 }
  const jeans = { ...basicPiece('jeans', 'Blue', 'b'), name: '=HYPERLINK("x")', laundry: true }
  const data: Data = {
    ...freshData(),
    items: [tee, jeans, ...freshData().items],
    worn: [
      { date: '2026-12-01', ids: ['a'], occasion: 'Everyday' },
      { date: '2026-12-03', ids: ['a'], occasion: 'Work' },
    ],
    shopping: [{ piece: jeans, status: 'bought', priceCents: 5000, date: 1 }],
  }
  const [head, first, second, end] = wardrobeTable(data).split('\r\n')
  assert.equal(head.split(',').length, 12)
  assert.equal(
    first,
    `White T-shirt,Tops,White,,${tee.style},"Arket, ""M""",20.00,2,2026-12-03,10.00,No,No`,
  )
  // Text that looks like a formula stays text, and samples are not listed.
  assert.ok(second.startsWith(`"'=HYPERLINK(""x"")",Bottoms,Blue,Denim,`))
  assert.ok(second.endsWith(',50.00,0,,,Yes,No'))
  assert.equal(end, '')
})
