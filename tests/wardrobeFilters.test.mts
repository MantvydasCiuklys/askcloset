import test from 'node:test'
import assert from 'node:assert/strict'
import { freshData, type Piece } from '../src/stylist.ts'
import { afterWardrobeChange, browseWardrobe, wardrobeColors } from '../src/wardrobeFilters.ts'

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

test('imports keep relevant filters and release only the ones hiding new pieces', () => {
  const { items } = freshData()
  const tee = items.find((p) => p.id === 'tee')!
  const another = { ...tee, id: 'my-tee', name: 'My white shirt' }
  const filters = { availability: 'Ready to wear', sort: 'Name A–Z', color: 'White' } as const
  assert.equal(
    afterWardrobeChange([tee], [another, tee], 'Tops', 'white', filters, [tee, another]),
    undefined,
  )
  const black = { ...another, id: 'black', color: 'Black', name: 'Black T-shirt' }
  assert.deepEqual(afterWardrobeChange([tee], [tee, black], 'Tops', 'white', filters, [tee]), {
    query: '',
    category: 'Tops',
    filters: { availability: 'Ready to wear', sort: 'Name A–Z' },
  })
  const sneakers = { ...another, category: 'Shoes' as const, name: 'White sneakers' }
  assert.deepEqual(afterWardrobeChange([tee], [sneakers, tee], 'Tops', 'white', filters, [tee]), {
    query: 'white',
    category: 'All',
    filters,
  })
})

test('cleaning the last filtered piece reveals it without clearing other choices', () => {
  const { items } = freshData()
  const tee = items.find((p) => p.id === 'tee')!
  const dirty = { ...tee, laundry: true }
  const filters = { color: 'White', availability: 'In laundry' } as const
  assert.deepEqual(afterWardrobeChange([dirty], [tee], 'Tops', 'tee', filters, []), {
    category: 'Tops',
    query: 'tee',
    filters: { color: 'White' },
  })
  assert.equal(afterWardrobeChange([tee], [tee], 'Tops', 'tee', filters, []), undefined)
})
