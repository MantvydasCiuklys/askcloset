import assert from 'node:assert/strict'
import test from 'node:test'
import { createPhotoCache } from '../src/photoCache.ts'

function fixture() {
  const reads: {
    id: string
    size?: 'thumb'
    signal: AbortSignal
    finish: (src: string) => void
  }[] = []
  const photos = createPhotoCache((id, signal, size) => {
    const { promise, resolve } = Promise.withResolvers<string>()
    reads.push({ id, size, signal, finish: resolve })
    return promise
  })
  return { photos, reads }
}

test('a full read can serve both sizes, but a thumbnail never satisfies a detail view', async () => {
  const { photos, reads } = fixture()
  const full = photos.request('coat')
  const tile = photos.request('coat', 'thumb')
  assert.equal(tile.promise, full.promise)
  full.release()
  reads[0].finish('original')
  assert.equal(await tile.promise, 'original')
  assert.equal(await photos.request('coat', 'thumb').promise, 'original')
  assert.equal(reads.length, 1)
  photos.discard('coat', 'original', 'thumb')
  assert.equal(photos.lookup('coat'), undefined)

  const thumb = photos.request('coat', 'thumb')
  assert.equal(photos.request('coat', 'thumb').promise, thumb.promise)
  const detail = photos.request('coat')
  assert.notEqual(detail.promise, thumb.promise)
  assert.deepEqual(
    reads.map((r) => r.size),
    [undefined, 'thumb', undefined],
  )
  reads[1].finish('small')
  assert.equal(await thumb.promise, 'small')
  assert.equal(photos.lookup('coat'), undefined)
  reads[2].finish('large')
  assert.equal(await detail.promise, 'large')
  photos.discard('coat', 'original', 'thumb')
  assert.equal(photos.lookup('coat', 'thumb'), 'small')
  photos.discard('coat', 'small', 'thumb')
  assert.equal(photos.lookup('coat'), 'large')
})

test('four shared slots and one queued download when a thumbnail is upgraded before dispatch', async () => {
  const { photos, reads } = fixture()
  const active = ['a', 'b', 'c', 'd'].map((id, i) => photos.request(id, i % 2 ? 'thumb' : undefined))
  const grid = photos.request('e', 'thumb')
  const detail = photos.request('e')
  const other = photos.request('f', 'thumb')
  assert.equal(grid.promise, detail.promise)
  assert.equal(reads.length, 4)
  grid.release()
  other.release()
  await assert.rejects(other.promise, /no longer requested/)
  reads[0].finish('a')
  await active[0].promise
  assert.equal(reads.length, 5)
  assert.equal(reads[4].id, 'e')
  assert.equal(reads[4].size, undefined)
  for (const read of reads) read.finish(read.id)
  await Promise.all(active.map((item) => item.promise))
  assert.equal(await detail.promise, 'e')
  assert.equal(photos.lookup('e', 'thumb'), 'e')
})

test('release cancels only its own size, while deletion also stops the other size and late data', async () => {
  const { photos, reads } = fixture()
  const small = photos.request('a', 'thumb')
  const large = photos.request('a')
  small.release()
  await assert.rejects(small.promise, /no longer requested/)
  assert.equal(reads[0].signal.aborted, true)
  assert.equal(reads[1].signal.aborted, false)
  photos.forget('a')
  await assert.rejects(large.promise, /no longer requested/)
  assert.equal(reads[1].signal.aborted, true)
  for (const read of reads) read.finish('late')
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(photos.lookup('a', 'thumb'), undefined)
  const next = photos.request('a', 'thumb')
  const another = photos.request('a')
  photos.forget('a')
  await Promise.all([next, another].map((r) => assert.rejects(r.promise, /no longer requested/)))
  for (const read of reads) {
    assert.ok(read.signal.aborted)
    read.finish('late again')
  }
})

test('sizes and unusual IDs share a single bounded LRU without key collisions', () => {
  const { photos } = fixture()
  photos.put('a', 'small', 'thumb')
  photos.put('t:a', 'other')
  photos.put('a', 'original')
  assert.equal(photos.lookup('a', 'thumb'), 'small')
  photos.forget('a')
  assert.equal(photos.lookup('a', 'thumb'), undefined)
  assert.equal(photos.lookup('t:a'), 'other')
  for (let n = 1; n <= 64; n++) photos.put(String(n), 'value', n % 2 ? 'thumb' : undefined)
  assert.equal(photos.lookup('t:a'), undefined)
  assert.equal(photos.lookup('1', 'thumb'), 'value')
  photos.put('65', 'last')
  assert.equal(photos.lookup('2'), undefined)
  const large = 'p'.repeat(7 * 1024 * 1024)
  photos.put('older', large)
  photos.put('newer', large, 'thumb')
  assert.equal(photos.lookup('older'), undefined)
  assert.ok(photos.lookup('newer', 'thumb'))
})
