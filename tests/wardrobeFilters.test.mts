import test from 'node:test'
import assert from 'node:assert/strict'
import { freshData, type Piece } from '../src/stylist.ts'
import { browseWardrobe, wardrobeColors } from '../src/wardrobeFilters.ts'

const ids = (items: Piece[]) => items.map((p) => p.id)

test('search combines words across name, color, material and style in any order', () => {
  const { items } = freshData()
  assert.deepEqual(ids(browseWardrobe(items, 'All', '  cotton WHITE  minimal ', {})), ['tee'])
  assert.deepEqual(ids(browseWardrobe(items, 'Tops', 'light-blue classic oxford', {})), ['shirt'])
  assert.deepEqual(browseWardrobe(items, 'All', 'wool oxford', {}), [])
  assert.deepEqual(browseWardrobe(items, 'All', ' ', {}), items)
})

test('filters combine with category and include only the selected laundry state', () => {
  const { items } = freshData()
  items.find((p) => p.id === 'shirt')!.laundry = true
  const filter = { color: 'LIGHT BLUE', style: 'Classic' } as const
  assert.deepEqual(ids(browseWardrobe(items, 'Tops', '', filter)), ['shirt'])
  assert.deepEqual(ids(browseWardrobe(items, 'Tops', '', { availability: 'In laundry' })), ['shirt'])
  assert.deepEqual(browseWardrobe(items, 'Tops', '', { ...filter, availability: 'Ready to wear' }), [])
  assert.deepEqual(browseWardrobe(items, 'Tops', '', { ...filter, style: 'Casual' }), [])
  assert.deepEqual(browseWardrobe(items, 'Outerwear', '', filter), [])
  assert.deepEqual(ids(browseWardrobe(items, 'Tops', 'cream', { availability: 'Ready to wear' })), [
    'breton',
  ])
})

test('custom colors keep the first spelling and match across capitalization and hyphens', () => {
  const { items } = freshData()
  const colors = ['Rose gold', 'rose-GOLD ', '', 'Cream']
  const wardrobe = colors.map((color, i) => ({ ...items[i], color }))
  assert.deepEqual(wardrobeColors(wardrobe), ['Cream', 'Rose gold'])
  assert.deepEqual(browseWardrobe(wardrobe, 'All', '', { color: 'Rose gold' }), wardrobe.slice(0, 2))
})

test('alphabetic sorting leaves recently added order untouched', () => {
  const { items } = freshData()
  const before = items.slice()
  const sorted = browseWardrobe(items, 'All', '', { sort: 'Name A–Z' })
  assert.equal(sorted[0].name, 'Belted trench')
  assert.deepEqual(items, before)
  assert.deepEqual(browseWardrobe(items, 'All', '', {}), before)
})
