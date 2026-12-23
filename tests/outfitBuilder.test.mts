import test from 'node:test'
import assert from 'node:assert/strict'
import { basicPiece } from '../src/basics.ts'
import { nextStep, togglePiece } from '../src/outfitBuilder.ts'
import type { Piece } from '../src/stylist.ts'

const [tee, shirt, jeans, dress, sneakers, bag] = (
  [
    ['tee', 'White'],
    ['shirt', 'Light blue'],
    ['jeans', 'Blue'],
    ['dress', 'Black'],
    ['sneakers', 'White'],
    ['blackbag', 'Black'],
  ] as const
).map(([template, color]) => basicPiece(template, color, template))
const build = (...pieces: Piece[]) => pieces.reduce(togglePiece, []).map((p) => p.id)

test('one piece of each kind, and a dress replaces a top and bottoms', () => {
  assert.deepEqual(build(tee, jeans, shirt), ['jeans', 'shirt'])
  assert.deepEqual(build(tee, jeans, sneakers, bag, dress), ['sneakers', 'blackbag', 'dress'])
  assert.deepEqual(build(dress, sneakers, jeans), ['sneakers', 'jeans'])
  assert.deepEqual(build(tee, tee), [])
})

test('the next step leads to a complete outfit', () => {
  assert.equal(nextStep([])?.category, 'Tops')
  assert.equal(nextStep([jeans, sneakers])?.category, 'Tops')
  assert.equal(nextStep([tee])?.category, 'Bottoms')
  assert.equal(nextStep([dress])?.category, 'Shoes')
  assert.equal(nextStep([tee, jeans, sneakers]), undefined)
  assert.equal(nextStep([dress, sneakers]), undefined)
})
