import test from 'node:test'
import assert from 'node:assert/strict'
import { describedPrice } from '../src/describeFind.ts'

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
