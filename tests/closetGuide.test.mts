import test from 'node:test'
import assert from 'node:assert/strict'
import { basicPiece } from '../src/basics.ts'
import { closetGuide } from '../src/closetGuide.ts'

test('building a closet depends on what is missing, not how many items were added', () => {
  const top = basicPiece('tee', 'White', 't')
  const bottom = basicPiece('jeans', 'Blue', 'b')
  const dress = basicPiece('dress', 'Black', 'd')
  const shoes = basicPiece('sneakers', 'White', 's')
  const bag = basicPiece('tote', 'Navy', 'bag')
  assert.match(closetGuide([]).hint, /No photos/)
  assert.match(closetGuide([bag]).hint, /a top, bottoms and shoes/)
  assert.match(closetGuide([bottom, bag]).hint, /a top and shoes/)
  assert.match(closetGuide([top, bottom, bag]).hint, /Add shoes/)
  assert.match(closetGuide([dress]).hint, /Add shoes/)
  assert.equal(closetGuide([dress, shoes]).building, false)
  assert.equal(closetGuide([top, { ...bottom, laundry: true }, shoes]).building, false)
})
