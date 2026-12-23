import assert from 'node:assert/strict'
import test from 'node:test'
import { basicPiece } from '../src/basics.ts'
import { forSeason } from '../src/seasonalClothes.ts'
import type { Piece } from '../src/stylist.ts'

process.env.TZ = 'Europe/Vilnius'
const base = basicPiece('tee', 'White', 'base')
const group: Record<string, Piece['category']> = {
  utility: 'Outerwear',
  boots: 'Shoes',
  heels: 'Shoes',
  sneakers: 'Shoes',
  jeans: 'Bottoms',
}
const named = (template: string, name: string, changes?: Partial<Piece>): Piece => ({
  ...base,
  id: name,
  template,
  category: group[template] ?? 'Tops',
  material: '',
  name,
  ...changes,
})
const items = [
  named('tee', 'White T-shirt'),
  named('utility', 'Navy puffer jacket'),
  named('knit', 'Wool sweater', { material: 'Wool' }),
  named('boots', 'Winter boots'),
  named('boots', 'Black ankle boots'),
  named('heels', 'Brown sandals'),
  named('jeans', 'Denim shorts'),
  named('jeans', 'Running shorts'),
  named('shirt', 'Linen shirt', { material: 'Linen' }),
  named('sneakers', 'House slippers'),
]
const cold = new Date(2027, 0, 12, 12)
const mild = new Date(2027, 3, 12, 12)
const warm = new Date(2027, 6, 12, 12)
const names = (pieces: Piece[]) => pieces.map((p) => p.name)

test('clothes for the other season are suggested, and everyday ones never are', () => {
  const none = { plan: {} }
  assert.deepEqual(names(forSeason(items, false, none, '2027-01-12', cold)), [
    'Brown sandals',
    'Denim shorts',
    'Linen shirt',
  ])
  assert.deepEqual(names(forSeason(items, false, none, '2027-07-12', warm)), [
    'Navy puffer jacket',
    'Wool sweater',
    'Winter boots',
  ])
  assert.deepEqual(forSeason(items, false, none, '2027-04-12', mild), [])
})

test('clothes in use stay, and what was put away comes back in its season', () => {
  const used = {
    plan: {
      '2027-01-20': { ids: ['Brown sandals'], occasion: 'Weekend' as const, title: 'Trip', story: '' },
    },
    worn: [{ date: '2027-01-10', ids: ['Linen shirt'], occasion: 'Work' as const }],
  }
  assert.deepEqual(names(forSeason(items, false, used, '2027-01-12', cold)), ['Denim shorts'])
  const away = items.map((p) => ({ ...p, stored: true as const }))
  assert.deepEqual(names(forSeason(away, true, { plan: {} }, '2027-07-12', warm)), [
    'Brown sandals',
    'Denim shorts',
    'Linen shirt',
  ])
  assert.ok(forSeason(away, true, { plan: {} }, '2027-01-12', cold).length === 3)
})
