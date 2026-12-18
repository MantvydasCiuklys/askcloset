import assert from 'node:assert/strict'
import test from 'node:test'
import { matchLabels, type Match } from '../src/matchLabels.ts'
import type { Piece } from '../src/stylist.ts'

function cardigan(id: string, patch: Partial<Piece> = {}): Match {
  return {
    piece: {
      id,
      name: 'Red cardigan',
      color: 'Red',
      style: 'Casual',
      category: 'Tops',
      material: 'Cotton',
      ...patch,
    },
    reason: 'Same type and color',
  }
}

test('unique labels stay short and expose laundry even on a one-item list', () => {
  assert.deepEqual(matchLabels([]), [])
  const single = cardigan('only')
  assert.deepEqual(matchLabels([single]), [{ ...single, label: 'Red cardigan' }])
  assert.equal(matchLabels([cardigan('only', { laundry: true })])[0].label, 'Red cardigan, In laundry')
})

test('label the full list before taking previews and keep each original piece, reason and order', () => {
  const matches = [
    cardigan('merino', { material: 'Merino wool', style: 'Classic' }),
    cardigan('sweater', { name: 'Red sweater' }),
    cardigan('cashmere', { material: 'Cashmere' }),
    cardigan('cotton', { laundry: true }),
  ]
  const labels = matchLabels(matches)
  for (const [i, match] of matches.entries()) {
    assert.equal(labels[i].piece, match.piece)
    assert.equal(labels[i].reason, match.reason)
  }
  assert.deepEqual(
    labels.map((m) => m.label),
    [
      'Red cardigan, Merino wool, Classic, 1 of 3',
      'Red sweater',
      'Red cardigan, Cashmere, Casual, 2 of 3',
      'Red cardigan, Cotton, Casual, In laundry, 3 of 3',
    ],
  )
  assert.deepEqual(
    labels.map((m) => m.details),
    ['Merino wool · Classic', undefined, 'Cashmere · Casual', 'Cotton · Casual · In laundry'],
  )
  assert.deepEqual(
    labels.map((m) => m.position),
    [1, undefined, 2, 3],
  )
  assert.deepEqual(matchLabels(matches).slice(0, 2), labels.slice(0, 2))
})

test('unknown or estimated fabric and identical illustrations use position without fabricated details', () => {
  const unspecified = { style: 'Any style', template: 'cherry' } as const
  const labels = matchLabels([
    cardigan('photo-1', { ...unspecified, material: 'Cashmere', materialEstimated: true }),
    cardigan('photo-2', { ...unspecified, material: ' ' }),
  ])
  assert.deepEqual(
    labels.map((m) => m.label),
    ['Red cardigan, Material unknown, 1 of 2', 'Red cardigan, Material unknown, 2 of 2'],
  )
  assert.ok(labels.every((m) => m.details === 'Material unknown'))
})

test('case and spacing variants in pairing names show differing colors and categories', () => {
  const labels = matchLabels([
    cardigan('top', { name: 'Layer piece' }),
    cardigan('jacket', { name: 'LAYER  Piece ', category: 'Outerwear', color: 'Blue' }),
  ])
  assert.deepEqual(
    labels.map((m) => m.details),
    ['Tops · Red · Cotton · Casual', 'Outerwear · Blue · Cotton · Casual'],
  )
})
