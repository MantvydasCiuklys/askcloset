import { test } from 'node:test'
import { closetList } from '../src/closetList.ts'
import assert from 'node:assert/strict'
import { freshData, type Piece } from '../src/stylist.ts'
import { examples, checkPurchase } from '../src/purchase.ts'
import { references } from '../src/references.ts'

test('the shop piece is only a preview, with real matches and distinct outfits', () => {
  const data = freshData()
  const before = JSON.stringify(data)
  for (const candidate of examples) {
    const { similar, pairs, ideas, withMatch } = checkPurchase(candidate, data, data.items)
    assert.ok(ideas.length >= 3)
    assert.equal(
      new Set(
        ideas.map((i) =>
          i.items
            .map((p) => p.id)
            .sort()
            .join(','),
        ),
      ).size,
      ideas.length,
    )
    for (const { piece } of pairs) {
      assert.ok(!similar.some((m) => m.piece === piece))
      assert.ok(withMatch(piece)?.items.includes(piece))
    }
    for (const idea of ideas) {
      assert.equal(idea.items[0], candidate)
      assert.ok(idea.items.slice(1).every((p) => data.items.includes(p)))
      assert.equal(new Set(idea.items.map((p) => p.category)).size, idea.items.length)
    }
  }
  assert.equal(JSON.stringify(data), before)
})
test('visual lookalikes are distinct from things to wear together', () => {
  const data = freshData()
  const preview = { ...examples[0], id: 'store', visual: references.cherry }
  const { similar, pairs } = checkPurchase(preview, data, data.items)
  assert.deepEqual(
    similar.map((m) => m.piece.id),
    ['knit', 'butter'],
  )
  assert.ok(pairs.some((m) => m.piece.id === 'jeans'))
  assert.ok(!pairs.some((m) => m.piece.id === 'knit'))
  assert.equal(checkPurchase(examples[3], data, data.items).similar.length, 0)
})
test('image similarity finds a duplicate despite conflicting tags and laundry status', () => {
  const data = freshData()
  const owned: Piece = {
    ...examples[2],
    id: 'local',
    name: 'A favorite',
    laundry: true,
    category: 'Accessories',
    visual: references.olive,
  }
  const result = checkPurchase(examples[2], data, [owned])
  assert.equal(result.similar[0].piece, owned)
  assert.equal(result.pairs.length, 0)
  assert.equal(result.ideas.length, 0)
})
test('only the selected wardrobe is considered, even if it is small or empty', () => {
  const data = freshData()
  const jeans = data.items.find((p) => p.id === 'jeans')!
  const owned = { ...jeans, id: 'owned', photo: 'id' }
  const only = checkPurchase(examples[0], data, [owned])
  assert.deepEqual(
    only.ideas.map((i) => i.items),
    [[examples[0], owned]],
  )
  const empty = checkPurchase(examples[0], data, [])
  assert.deepEqual([empty.similar, empty.pairs, empty.ideas], [[], [], []])
})

test('a hoodie is shown with flat shoes before heels', () => {
  const own = closetList('black trousers, black heels, brown loafers').rows.map((r, i) => ({
    ...r.piece!,
    id: 'own-' + i,
  }))
  const hoodie = { ...closetList('black hoodie').rows[0].piece!, id: 'store' }
  const [first] = checkPurchase(hoodie, freshData(), own).ideas
  assert.ok(first.items.some((p) => p.name === 'Brown loafers'))
})
