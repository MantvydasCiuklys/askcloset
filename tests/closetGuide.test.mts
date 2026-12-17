import test from 'node:test'
import assert from 'node:assert/strict'
import { basicPiece, basicCatalog } from '../src/basics.ts'
import { starterPieces, closetGuide } from '../src/closetGuide.ts'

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

test('every starter preview has three distinct complementary pieces and a full outfit', () => {
  for (const basic of basicCatalog) {
    const candidate = basicPiece(basic.template, basic.color, 'test')
    const choices = starterPieces(candidate)
    assert.equal(choices.length, 3)
    const items = choices.map((item) => basicPiece(item.template, item.color, 'test-' + item.template))
    const preview = [candidate, ...items]
    const categories = new Set(preview.map((piece) => piece.category))
    assert.equal(categories.size, 4)
    if (categories.has('Dresses')) assert.ok(!categories.has('Tops') && !categories.has('Bottoms'))
    assert.equal(closetGuide(preview).building, false)
  }
})
