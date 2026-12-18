import assert from 'node:assert/strict'
import test from 'node:test'
import type { Check } from '../src/checks.ts'
import { savings, upsertEntry, type ShoppingEntry } from '../src/journal.ts'
import { linkMatches } from '../src/linkMatches.ts'
import { examples } from '../src/purchase.ts'

const url = 'https://shop.example/cardigan?color=red&size=M#regular'
const piece = { ...examples[0], id: 'one', template: 'cherry' }
const row: Check = { check: { piece, original: '' }, url, priceCents: 6500 }
const skip: ShoppingEntry = { piece, url, status: 'skipped', priceCents: 6500, date: 1 }

test('reopening uses the entire valid product link, including query and fragment', () => {
  const same = '  HTTPS://Shop.EXAMPLE:443/cardigan?color=red&size=M#regular '
  assert.equal(linkMatches(same, [row], [])[0].piece, piece)
  assert.equal(linkMatches(url, [], [{ ...skip, url: same }])[0].priceCents, 6500)
  for (const variant of [
    url.replace('red', 'blue'),
    url.replace('size=M', 'size=S'),
    url.replace('#regular', '#tall'),
    url.replace('/cardigan', '/Cardigan'),
    url.replace('https:', 'http:'),
  ])
    assert.deepEqual(linkMatches(variant, [row], [skip]), [])
  for (const invalid of ['', 'javascript:alert(1)', 'https://user:secret@shop.example/cardigan'])
    assert.deepEqual(linkMatches(invalid, [{ ...row, url: invalid }], [{ ...skip, url: invalid }]), [])
})

test('revisiting a decision retains its identity and preserves intentional variants', () => {
  const wish = { ...skip, status: 'wish' as const, piece: { ...piece, id: 'two' } }
  const [live, other] = linkMatches(url, [row], [skip, wish])
  assert.equal(live.status, 'skipped')
  assert.equal(live.saved, undefined)
  assert.equal(live.piece, piece)
  assert.equal(other.saved, wish)
  const [saved] = linkMatches(url, [], [skip])
  assert.equal(saved.saved, skip)
  assert.deepEqual(savings(upsertEntry([skip], { ...skip, piece: saved.piece })), {
    count: 1,
    cents: 6500,
  })
  const bought = { ...skip, status: 'bought' as const }
  assert.equal(linkMatches(url, [row], [bought])[0].saved, bought)
})

test('live checks retain pending edits while removed or updated journal links supersede old ones', () => {
  const edit = { ...row, priceCents: 4100 }
  assert.equal(linkMatches(url, [edit], [])[0].priceCents, 4100)
  assert.equal(linkMatches(url, [edit], [skip])[0].edited, true)
  for (const [priceCents, expected] of [
    [undefined, 6500],
    [null, undefined],
    [0, 0],
    [4100, 4100],
  ] as const)
    assert.equal(linkMatches(url, [{ ...row, priceCents }], [skip])[0].priceCents, expected)
  assert.deepEqual(linkMatches(url, [row], [{ ...skip, url: undefined }]), [])
  const newUrl = 'https://other.example/101'
  const changed = { ...skip, url: newUrl }
  assert.deepEqual(linkMatches(url, [row], [changed]), [])
  assert.equal(linkMatches(newUrl, [edit], [changed])[0].priceCents, 4100)
})
