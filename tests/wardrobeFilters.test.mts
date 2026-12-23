import test from 'node:test'
import assert from 'node:assert/strict'
import { freshData, type Piece } from '../src/stylist.ts'
import {
  afterWardrobeChange,
  browseWardrobe,
  coversResting,
  restingLabel,
  wardrobeColors,
} from '../src/wardrobeFilters.ts'
import { firstWear, wearStats } from '../src/wear.ts'

const ids = (items: Piece[]) => items.map((p) => p.id)

test('search combines words across name, color, material and style in any order', () => {
  const { items } = freshData()
  assert.deepEqual(ids(browseWardrobe(items, 'All', '  cotton WHITE  minimal ', {})), ['tee'])
  assert.deepEqual(ids(browseWardrobe(items, 'Tops', 'light-blue classic oxford', {})), ['shirt'])
  assert.deepEqual(browseWardrobe(items, 'All', 'wool oxford', {}), [])
  assert.deepEqual(browseWardrobe(items, 'All', ' ', {}), items)
  // The owner's own note counts as well.
  const noted = items.map((p) => (p.id === 'tee' ? { ...p, note: 'Arket, size M' } : p))
  assert.deepEqual(ids(browseWardrobe(noted, 'All', 'arket m', {})), ['tee'])
  // Pieces have English names, but the words may be Lithuanian. The brand still counts.
  assert.deepEqual(ids(browseWardrobe(noted, 'All', 'balti marškinėliai', {})), ['tee'])
  assert.deepEqual(ids(browseWardrobe(noted, 'All', 'marškinėliai arket', {})), ['tee'])
  assert.deepEqual(browseWardrobe(noted, 'All', 'marškinėliai zara', {}), [])
  // A name in the owner's language is found as it is.
  const named = items.map((p) => (p.id === 'tee' ? { ...p, name: 'Mano megztinis' } : p))
  assert.deepEqual(ids(browseWardrobe(named, 'All', 'megztinis', {})), ['tee'])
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

test('wear history finds resting pieces and sorts by days worn', () => {
  const items = freshData().items.filter((p) => ['shirt', 'tee', 'knit', 'jeans'].includes(p.id))
  const log = [
    { date: '2026-12-20', ids: ['tee', 'jeans'], occasion: 'Work' as const },
    { date: '2026-12-01', ids: ['tee'], occasion: 'Work' as const },
    { date: '2026-11-22', ids: ['shirt', 'tee'], occasion: 'Work' as const },
  ]
  const wears = wearStats(log, '2026-12-22')
  const browse = (filters: object, search = '') =>
    ids(browseWardrobe(items, 'All', search, filters, wears))
  assert.deepEqual(browse({ worn: restingLabel }), ['shirt', 'knit'])
  assert.deepEqual(browse({ worn: restingLabel }, 'red'), ['knit'])
  assert.deepEqual(browse({ sort: 'Most worn' }), ['tee', 'shirt', 'jeans', 'knit'])
  assert.deepEqual(browse({ sort: 'Least worn' }), ['knit', 'shirt', 'jeans', 'tee'])
  assert.equal(coversResting(wears, firstWear(log), '2026-12-22'), true)
  // A log that is only a few days old cannot show a month without wear.
  assert.equal(coversResting(wears, '2026-12-01', '2026-12-22'), false)
  assert.equal(coversResting(new Map(), firstWear([]), '2026-12-22'), false)
})

test('grey and gray are one color, and a slip in a short word still finds the piece', () => {
  const [first, second] = freshData().items
  const items = [
    { ...first, color: 'Gray' },
    { ...second, color: 'grey' },
  ]
  assert.equal(wardrobeColors(items).filter((color) => /gr[ae]y/i.test(color)).length, 1)
  assert.equal(browseWardrobe(items, 'All', '', { color: 'Grey' }).length, 2)

  const coat = {
    ...first,
    id: 'coat',
    name: 'Camel coat',
    color: 'Camel',
    category: 'Outerwear' as const,
  }
  assert.deepEqual(ids(browseWardrobe([coat], 'All', 'caot', {})), ['coat'])
  assert.deepEqual(browseWardrobe([coat], 'All', 'boat', {}), [])
})
