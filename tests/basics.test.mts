import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  basicCatalog,
  suggestedBasics,
  basicKey,
  basicPiece,
  collectBasics,
  ownedBasicKeys,
} from '../src/basics.ts'
import { basicColors } from '../src/basicColors.ts'
import {
  freshData,
  hasButtons,
  isPersonal,
  stylingItems,
  recommend,
  removePieces,
} from '../src/stylist.ts'

test('all offered colors produce named personal pieces without inventing image data', () => {
  const sources = freshData().items
  const ids = new Set<string>()
  for (const basic of basicCatalog) {
    assert.equal(basic.color, basic.colors[0])
    assert.equal(new Set(basic.colors).size, basic.colors.length)
    assert.ok(!ids.has(basic.template))
    ids.add(basic.template)
    for (const color of basic.colors) {
      if (basic.colors.length > 1) assert.ok(basicColors[color])
      const p = basicPiece(basic.template, color, 'own')
      assert.equal(p.id, 'own')
      assert.equal(p.template, basic.template)
      assert.equal(p.color, color)
      assert.equal(p.category, basic.category)
      assert.ok(p.name.startsWith(color + ' '))
      assert.ok(isPersonal(p))
      assert.equal(p.photo, undefined)
      assert.equal(p.visual, undefined)
    }
  }
  assert.ok(!ids.has('suede'))
  assert.ok(sources.every((p) => !isPersonal(p)))
  assert.equal(basicPiece('tee', 'White', 'x').name, 'White T-shirt')
  assert.equal(basicPiece('knit', 'Red', 'y').name, 'Red sweater')
  assert.ok(hasButtons(basicPiece('cherry', 'Cream', 'z')))
  assert.ok(hasButtons(basicPiece('shirt', 'Navy', 'w')))
  assert.throws(() => basicPiece('sneakers', 'Purple', 'x'))
  assert.throws(() => basicPiece('unknown', 'Black', 'y'))
})

test('selections skip existing variants and their renamed or uploaded equivalents', () => {
  const mine = [
    { ...basicPiece('tee', 'White', 'previous'), name: 'My favorite', laundry: true },
    {
      id: 'upload',
      photo: 'id',
      category: 'Bottoms',
      name: 'blue jeans',
      color: 'blue',
      style: 'Casual',
      material: 'Denim',
    } as const,
    ...freshData().items,
  ]
  const existing = ownedBasicKeys(mine)
  assert.ok(existing.has(basicKey('tee', 'White')))
  assert.ok(existing.has(basicKey('jeans', 'Blue')))
  assert.equal(existing.size, 2)
  let n = 0
  const selected = collectBasics(
    [
      { template: 'tee', color: 'White' },
      { template: 'tee', color: 'Black' },
      { template: 'jeans', color: 'Blue' },
      { template: 'tee', color: 'Black' },
      { template: 'tee', color: 'Navy' },
      { template: 'sneakers', color: 'White' },
    ],
    mine,
    () => String(++n),
  )
  assert.deepEqual(
    selected.map((p) => [p.id, p.name]),
    [
      ['1', 'Black T-shirt'],
      ['2', 'Navy T-shirt'],
      ['3', 'White sneakers'],
    ],
  )
  assert.equal(collectBasics([], mine, () => String(++n)).length, 0)
  assert.equal(n, 3)
})

test('the first three options create a wearable outfit and survive removal of samples', () => {
  const data = freshData()
  let n = 0
  const selected = collectBasics(basicCatalog.slice(0, 3), data.items, () => String(++n))
  assert.deepEqual(
    selected.map((p) => p.category),
    ['Tops', 'Bottoms', 'Shoes'],
  )
  const combined = { ...data, items: [...selected, ...data.items] }
  assert.deepEqual(stylingItems(combined.items), selected)
  const updated = removePieces(
    combined,
    data.items.map((p) => p.id),
  )
  assert.deepEqual(updated.items, selected)
  assert.deepEqual(recommend(updated, 'Any style', undefined, 0)[0].ids.sort(), ['1', '2', '3'])
})

test('shopping starts with outfit gaps and a similar garment without disturbing the catalog', () => {
  const candidate = basicPiece('cherry', 'Black', 'store-item')
  const first = (wardrobe: (typeof candidate)[]) => suggestedBasics(wardrobe, candidate)
  const names = (entries: ReturnType<typeof first>) => entries.map((b) => b.template)
  const basics = names(first([]))
  assert.deepEqual(basics.slice(0, 3), ['jeans', 'sneakers', 'cherry'])
  assert.deepEqual([...basics].sort(), names(basicCatalog).sort())
  const jeans = basicPiece('jeans', 'Blue', 'j')
  assert.deepEqual(names(first([jeans])).slice(0, 2), ['sneakers', 'cherry'])
  assert.equal(names(first([{ ...jeans, laundry: true }]))[0], 'pants')
  assert.deepEqual(names(suggestedBasics([], basicPiece('dress', 'Red', 'store-dress'))).slice(0, 3), [
    'sneakers',
    'dress',
    'blackbag',
  ])
  assert.deepEqual(names(suggestedBasics([])).slice(0, 3), ['tee', 'jeans', 'sneakers'])
})
