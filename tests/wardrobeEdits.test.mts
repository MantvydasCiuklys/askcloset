import assert from 'node:assert/strict'
import test from 'node:test'
import { savings, spending, upsertEntry, type ShoppingEntry } from '../src/journal.ts'
import { freshData, keyFor, makeLook, type Data, type Piece } from '../src/stylist.ts'
import {
  clearPlan,
  droppedEntries,
  forgetPieces,
  importPieces,
  importSummary,
  rateLook,
  removalNote,
  replaceSaved,
  returnPiece,
  savePiece,
  setLaundry,
  setPrices,
  staleEntries,
  toggleSaved,
} from '../src/wardrobeEdits.ts'

function closet() {
  const base = freshData()
  const mine = (id: string, changes?: Partial<Piece>): Piece => ({
    ...base.items.find((p) => p.id === id)!,
    id: 'mine-' + id,
    template: id,
    ...changes,
  })
  const [top, pants, shoes] = [mine('tee'), mine('pants', { laundry: true }), mine('sneakers')]
  const entry = (piece: Piece, status: ShoppingEntry['status']): ShoppingEntry => ({
    piece,
    status,
    date: 5,
    priceCents: 1200,
  })
  const data: Data = {
    ...base,
    items: [top, pants, shoes],
    shopping: [entry(top, 'bought'), entry(shoes, 'wish')],
  }
  return { data, original: structuredClone(data), top, pants, shoes, mine, entry }
}

test('laundry reaches the receipt of the same piece and leaves the previous data intact', () => {
  const { data, original, top } = closet()
  const next = setLaundry(data, [top.id], true)
  assert.deepEqual(
    next.items.map((p) => !!p.laundry),
    [true, true, false],
  )
  assert.equal(next.shopping![0].piece.laundry, true)
  assert.equal(next.shopping![1], data.shopping![1])
  assert.deepEqual(data, original)
})

test('saving and rating a look both toggle without editing the original', () => {
  const { data, original, top, pants, shoes } = closet()
  const look = makeLook([top, pants, shoes], 'Work')
  const saved = toggleSaved(data, look)
  assert.deepEqual([saved.added, saved.next.saved], [true, [look]])
  const reordered = { ...look, ids: [...look.ids].reverse() }
  const removed = toggleSaved(saved.next, reordered)
  assert.deepEqual([removed.added, removed.next.saved], [false, []])
  const liked = rateLook(data, look, 1)
  assert.deepEqual([liked.rated, liked.next.ratings], [true, { [keyFor(look)]: 1 }])
  assert.equal(rateLook(liked.next, look, -1).next.ratings[keyFor(look)], -1)
  const cleared = rateLook(liked.next, look, 1)
  assert.deepEqual([cleared.rated, cleared.next.ratings], [false, {}])
  assert.deepEqual(data, original)
})

test('an imported photo updates the matching purchase, never a wish', () => {
  const { data, top, shoes, mine } = closet()
  const photos = [top, shoes].map((p) => ({ ...p, photo: 'new-' + p.id }))
  const { next, added } = importPieces(data, [...photos, mine('jeans')])
  assert.equal(added, 1)
  assert.equal(next.items.length, 4)
  assert.deepEqual(next.shopping![0], { ...data.shopping![0], piece: photos[0] })
  assert.equal(next.shopping![1], data.shopping![1])
  assert.equal(importSummary(added, 3), '1 added · 2 updated')
  assert.equal(importSummary(0, 1), '1 updated')
  assert.equal(importSummary(1, 1), 'Added to wardrobe')
  assert.equal(importSummary(2, 2), '2 pieces added to wardrobe')
})

test('buying keeps the exact look, even with laundry, unless a piece is missing or a sample', () => {
  const { data, pants, shoes, mine, entry } = closet()
  const shirt = mine('shirt', { name: 'New shirt' })
  const buy = (ids: string[], items = data.items) =>
    savePiece({ ...data, items }, shirt, { ...entry(shirt, 'bought'), look: { occasion: 'Work', ids } })
  const { next, exists, boughtLook } = buy([shirt.id, pants.id, shoes.id])
  assert.equal(exists, false)
  assert.equal(next.items[0], shirt)
  assert.deepEqual(boughtLook?.ids, [shirt.id, pants.id, shoes.id])
  assert.equal(boughtLook?.title, 'New shirt')
  assert.equal(next.saved[0], boughtLook)
  assert.ok(next.shopping!.some((e) => e.piece === shirt && e.priceCents === 1200))
  assert.equal(buy([shirt.id, 'gone']).boughtLook, undefined)
  const sample = freshData().items[0]
  assert.equal(buy([shirt.id, sample.id], [...data.items, sample]).boughtLook, undefined)
})

test('editing a piece updates its receipt and removing it deletes the receipt', () => {
  const { data, top, shoes } = closet()
  const renamed = { ...top, name: 'Work tee' }
  const { next, exists } = savePiece(data, renamed)
  assert.equal(exists, true)
  assert.equal(next.items[0], renamed)
  assert.equal(next.shopping![0].piece, renamed)
  const left = forgetPieces(next, [top.id])
  assert.deepEqual(
    left.shopping!.map((e) => e.piece.id),
    [shoes.id],
  )
  assert.deepEqual(droppedEntries(next.shopping!, left.shopping!), [next.shopping![0]])
})

test('a returned purchase leaves the wardrobe but stays in the history without its price', () => {
  const { data, top, pants, shoes, entry } = closet()
  const now = new Date(2026, 11, 18).getTime()
  const bought = { ...entry(top, 'bought'), date: now }
  const saved = [makeLook([top, pants, shoes], 'Work')]
  const owned: Data = { ...data, saved, shopping: [bought, entry(shoes, 'wish')] }
  const next = returnPiece(owned, top.id, now + 1)
  assert.ok(!next.items.some((p) => p.id === top.id))
  assert.deepEqual(next.saved, [])
  const [record, wish] = next.shopping!
  assert.deepEqual(record, { ...bought, status: 'skipped', returned: true, date: now + 1 })
  assert.equal(wish.status, 'wish')
  assert.equal(spending(owned.shopping!, new Date(now)), 1200)
  assert.equal(spending(next.shopping!, new Date(now)), 0)
  assert.equal(savings(next.shopping!).count, 0)
  // A new decision on the same piece is no longer about the return.
  assert.equal(upsertEntry(next.shopping!, { ...record, status: 'wish' })[0].returned, undefined)
  // Nothing was bought, so there is nothing to return.
  assert.equal(returnPiece(owned, shoes.id, now), owned)
})

test('clearing a plan removes that day only and leaves the previous data intact', () => {
  const { data, top, pants, shoes } = closet()
  const look = makeLook([top, pants, shoes], 'Work')
  const planned: Data = { ...data, plan: { '2026-01-01': look, '2026-01-02': look } }
  assert.deepEqual(Object.keys(clearPlan(planned, '2026-01-01').plan), ['2026-01-02'])
  assert.deepEqual(Object.keys(planned.plan), ['2026-01-01', '2026-01-02'])
})

test('another tab makes only removed pieces and changed media stale', () => {
  const { data, top, shoes, entry } = closet()
  const entries = data.shopping!
  const swap = (piece: Piece) => ({ ...data, shopping: [entry(piece, 'bought'), entry(shoes, 'wish')] })
  assert.deepEqual(staleEntries(entries, swap({ ...top, name: 'Renamed' })), [])
  assert.deepEqual(staleEntries(entries, swap({ ...top, photo: 'other' })), [entries[0]])
  assert.deepEqual(staleEntries(entries, swap({ ...top, modelId: 'model' })), [entries[0]])
  assert.deepEqual(staleEntries(entries, { ...data, shopping: undefined }), entries)
})

test('the removal note names what goes with a piece, and when it is for good', () => {
  const { mine } = closet()
  const shirt = mine('shirt', { name: 'Shirt' })
  assert.equal(removalNote([shirt], { saved: 0, planned: 0 }, false), 'Shirt will leave your wardrobe.')
  assert.equal(
    removalNote([shirt], { saved: 1, planned: 0 }, true),
    'Shirt will leave your wardrobe, along with 1 saved outfit and its shopping record.',
  )
  assert.equal(
    removalNote([{ ...shirt, photo: 'file', modelId: 'model' }], { saved: 2, planned: 1 }, true),
    'Shirt will leave your wardrobe, along with its 3D view, 2 saved outfits, 1 planned day' +
      ' and its shopping record. This can’t be undone.',
  )
  assert.equal(
    removalNote([shirt, mine('jeans')], { saved: 0, planned: 2 }, true),
    '2 pieces will leave your wardrobe, along with 2 planned days' + ' and their shopping records.',
  )
})

test('a changed outfit keeps its place among the saved ones and never appears twice', () => {
  const look = (...ids: string[]) => ({ title: ids.join(), ids, story: '', occasion: 'Work' as const })
  const [a, b, c] = [look('a', 'x'), look('b', 'x'), look('c', 'x')]
  assert.deepEqual(replaceSaved([a, b], b, c), [a, c])
  assert.deepEqual(replaceSaved([a, b, c], b, look('x', 'c')), [a, look('x', 'c')])
  assert.equal(replaceSaved([a], b, c), undefined)
  assert.equal(replaceSaved([a], undefined, c), undefined)
})

test('prices land on the purchase when there is one, and on the piece otherwise', () => {
  const [tee, jeans] = freshData().items.map((p, i) => ({ ...p, id: 'own-' + i }))
  const purchase = { piece: jeans, status: 'bought' as const, date: 1 }
  const data = { ...freshData(), items: [tee, jeans], shopping: [purchase] }
  const next = setPrices(
    data,
    new Map([
      [tee.id, 2000],
      [jeans.id, 6000],
    ]),
  )
  assert.deepEqual(
    next.items.map((p) => p.paidCents),
    [2000, undefined],
  )
  assert.equal(next.shopping?.[0].priceCents, 6000)
})
