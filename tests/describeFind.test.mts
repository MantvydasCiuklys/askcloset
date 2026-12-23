import test from 'node:test'
import assert from 'node:assert/strict'
import { closetList } from '../src/closetList.ts'
import { describedPiece, describedPrice, describeFind, withoutPicture } from '../src/describeFind.ts'

test('a price needs a euro sign or word, and is never cut out of a longer number', () => {
  for (const [text, price] of [
    ['navy blazer €89', '89'],
    ['navy blazer 49,95 €', '49,95'],
    ['49.95eur red sweater', '49.95'],
    ['red sweater 60 euros', '60'],
    ['jeans size 32 €70', '70'],
    ['501 jeans', undefined],
    ['blazer €1.299', undefined],
    ['blazer €12345678', undefined],
    ['50 europe tee', undefined],
  ] as const)
    assert.equal(describedPrice(text), price, text)
})

test('everyday words for shapes and shades are understood', () => {
  for (const [text, template, color, approximate] of [
    ['mustard turtleneck', 'knit', 'Yellow', false],
    ['black polo neck', 'knit', 'Black', false],
    ['black polo shirt', 'tee', 'Black', true],
    ['taupe overshirt', 'utility', 'Beige', true],
    ['navy puffer vest', 'utility', 'Navy', true],
    ['gray sweater vest', 'knit', 'Gray', false],
    ['nude mules', 'loafers', 'Beige', true],
    ['wine red dress', 'dress', 'Burgundy', false],
    ['red dress', 'dress', 'Red', false],
    ['white sneakers with green heel', 'sneakers', 'White', false],
    ['black with gold buttons blazer', 'blazer', 'Black', false],
    ['Nike Air Force 1 white', 'sneakers', 'White', false],
    ['white Converse tee', 'tee', 'White', false],
    ['black Dr. Martens', 'boots', 'Black', false],
    ['Levi’s 501 black', 'jeans', 'Black', false],
    ['turquoise blouse', 'shirt', 'Teal', true],
  ] as const) {
    const found = describeFind(text)
    assert.deepEqual(
      [found.basic?.template, found.color, found.approximate],
      [template, color, approximate],
      text,
    )
  }
  assert.equal(describeFind('khaki scarf').basic, undefined)
})

test('things without an illustration are named, so a photo can be suggested', () => {
  for (const [text, name] of [
    ['blue silk scarf', 'a scarf'],
    ['black flip-flops', 'flip-flops or slippers'],
    ['gray suit', 'a whole suit'],
    ['pilkas kostiumas', 'a whole suit'],
    ['Schlafanzug', 'sleepwear'],
    ['Hausschuhe', 'flip-flops or slippers'],
    ['rudas diržas', 'a belt'],
    ['Strumpfhose schwarz', 'socks or tights'],
    ['black swim shorts', 'swimwear'],
    ['something blue', undefined],
  ] as const)
    assert.equal(withoutPicture(text), name, text)
})

test('the name keeps the words that tell similar pieces apart', () => {
  for (const [text, name] of [
    ['black leather jacket', 'Black leather jacket'],
    ['brown chelsea boots', 'Brown Chelsea boots'],
    ['black puffer vest', 'Black puffer vest'],
    ['satin slip dress green', 'Green slip dress'],
    ['blue denim skirt', 'Blue denim skirt'],
    ['new balance 550 white', 'White sneakers'],
    ['oversized grey hoodie zara', 'Gray hoodie'],
    ['navy pinstripe blazer', 'Navy blazer'],
  ]) {
    const { basic, color, material, kind } = describeFind(text)
    assert.equal(describedPiece(basic!, color!, 'x', material, kind).name, name)
  }
  assert.equal(closetList('brown chelsea boots').rows[0].status, 'ready')
})
