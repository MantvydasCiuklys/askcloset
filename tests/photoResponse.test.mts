import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { getEventListeners } from 'node:events'
import { createPhotoCache } from '../src/photoCache.ts'
import { photoHeaders, photoPath, readPhoto } from '../src/photoResponse.ts'

const png = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10, 0)
const jpg = Uint8Array.of(255, 216, 255, 1)
const webp = Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64')
const uri = (mime: string, bytes: Uint8Array) =>
  'data:' + mime + ';base64,' + Buffer.from(bytes).toString('base64')

function reader(t: TestContext, mode: 'read' | 'stall' | 'fail' | 'missing') {
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'FileReader')
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, 'FileReader', prior)
    else Reflect.deleteProperty(globalThis, 'FileReader')
  })
  let aborted = false
  class LocalReader {
    result = ''
    onload!: () => void
    onerror!: () => void
    abort() {
      aborted = true // Native readers may skip the abort event.
    }
    async readAsDataURL(blob: Blob) {
      if (mode === 'stall') return
      if (mode === 'fail') return this.onerror()
      this.result = uri(
        blob.type || 'application/octet-stream',
        new Uint8Array(await blob.arrayBuffer()),
      )
      this.onload()
    }
  }
  Object.defineProperty(globalThis, 'FileReader', {
    configurable: true,
    value: mode === 'missing' ? undefined : LocalReader,
  })
  return () => aborted
}

test('older platforms request text and only allow inline PNG or JPEG responses', async (t) => {
  reader(t, 'missing')
  const { signal } = new AbortController()
  assert.equal(photoHeaders().Accept, 'text/plain')
  assert.equal(photoHeaders('thumb').Accept, 'text/plain')
  const text = uri('image/jpeg', jpg)
  assert.equal(await readPhoto(new Response(text), signal), text)
  for (const bad of [
    'https://outside.invalid/image',
    'data:image/svg+xml;base64,YQ==',
    'data:image/png;base64,',
  ]) {
    await assert.rejects(readPhoto(new Response(bad), signal), /Invalid photo/)
  }
})

test('only an explicit thumbnail can add a query or negotiate WebP', async (t) => {
  reader(t, 'read')
  const { signal } = new AbortController()
  assert.equal(photoPath('photo'), '/photos/photo')
  assert.equal(photoPath('photo', 'thumb'), '/photos/photo?size=thumb')
  assert.equal(photoPath('a/b?size=thumb#1'), '/photos/a%2Fb%3Fsize%3Dthumb%231')
  for (const id of ['', '.', '..', 'data:image/png;base64,a']) assert.throws(() => photoPath(id))
  assert.equal(photoHeaders('thumb').Accept, 'image/webp, image/png, image/jpeg, text/plain;q=0.5')
  for (const [mime, bytes] of [
    ['image/png', png],
    ['image/jpeg', jpg],
    ['image/webp', webp],
  ] as const) {
    const raw = new Response(bytes, { headers: { 'Content-Type': mime } })
    assert.equal(await readPhoto(raw, signal, 'thumb'), uri(mime, bytes))
    if (mime !== 'image/webp') {
      const text = uri(mime, bytes)
      assert.equal(await readPhoto(new Response(text), signal, 'thumb'), text)
    }
  }
  assert.equal(getEventListeners(signal, 'abort').length, 0)
})

test('thumbnail signatures, lengths and allowed inline types are checked independently', async (t) => {
  reader(t, 'read')
  const { signal } = new AbortController()
  const raw = (bytes: Uint8Array<ArrayBuffer>) =>
    new Response(bytes, { headers: { 'Content-Type': 'image/webp' } })
  await assert.rejects(readPhoto(raw(webp), signal), /Invalid photo/)
  for (const at of [0, 4, 8, 12, 16]) {
    const invalid = Uint8Array.from(webp)
    invalid[at] = 255
    await assert.rejects(readPhoto(raw(invalid), signal, 'thumb'), /Invalid photo/)
  }
  await assert.rejects(readPhoto(raw(webp.slice(0, 12)), signal, 'thumb'), /Invalid photo/)
  await assert.rejects(readPhoto(raw(png), signal, 'thumb'), /Invalid photo/)
  for (const src of [uri('image/webp', webp), uri('image/svg+xml', png), 'https://outside.invalid']) {
    await assert.rejects(readPhoto(new Response(src), signal, 'thumb'), /Invalid photo/)
  }
})

test('binary PNG and JPEG yield the existing data URIs with automatic fallback on older servers', async (t) => {
  reader(t, 'read')
  const { signal } = new AbortController()
  assert.equal(photoHeaders().Accept, 'image/png, image/jpeg, text/plain;q=0.5')
  for (const [mime, bytes] of [
    ['image/png', png],
    ['image/jpeg', jpg],
  ] as const) {
    const expected = uri(mime, bytes)
    const raw = new Response(bytes, { headers: { 'Content-Type': mime } })
    assert.equal(await readPhoto(raw, signal), expected)
    assert.equal(await readPhoto(new Response(expected), signal), expected)
  }
  assert.equal(getEventListeners(signal, 'abort').length, 0)
})

function androidResponse(t: TestContext, bytes: Uint8Array<ArrayBuffer>) {
  const response = new Response(null, { headers: { 'Content-Type': 'image/png' } })
  let closes = 0
  // Android network blobs can have no MIME type and need explicit disposal.
  const blob = Object.assign(new Blob([bytes]), {
    close: () => {
      closes++
    },
  })
  t.mock.method(response, 'blob', async () => blob)
  return { response, closes: () => closes }
}

test('native blobs without a MIME type use the signed-in response header and release memory', async (t) => {
  reader(t, 'read')
  const { signal } = new AbortController()
  const good = androidResponse(t, png)
  assert.equal(await readPhoto(good.response, signal), uri('image/png', png))
  assert.equal(good.closes(), 1)
  for (const bad of [jpg, new Uint8Array()]) {
    const input = androidResponse(t, bad)
    await assert.rejects(readPhoto(input.response, signal), /photo/)
    assert.equal(input.closes(), 1)
  }
})

for (const mode of ['fail', 'stall'] as const) {
  test('native blobs close on reader ' + (mode === 'fail' ? 'failure' : 'cancellation'), async (t) => {
    const aborted = reader(t, mode)
    const controller = new AbortController()
    const input = androidResponse(t, png)
    const pending = readPhoto(input.response, controller.signal)
    if (mode === 'stall') {
      await new Promise((resolve) => setImmediate(resolve))
      controller.abort()
      assert.equal(aborted(), true)
    }
    await assert.rejects(pending, /photo/i)
    assert.equal(input.closes(), 1)
    assert.equal(getEventListeners(controller.signal, 'abort').length, 0)
  })
}

test('last reader cancellation frees a slot, while a shared photo or render handoff stays active', async () => {
  const started = new Map<string, { signal: AbortSignal; finish: () => void }>()
  const cache = createPhotoCache(
    (id, signal) =>
      new Promise((resolve, reject) => {
        started.set(id, { signal, finish: () => resolve('photo-' + id) })
        signal.addEventListener('abort', () => reject(signal.reason))
      }),
  )
  const handles = ['a', 'b', 'c', 'd', 'e', 'f'].map(cache.request)
  assert.deepEqual([...started.keys()], ['a', 'b', 'c', 'd'])
  const shared = cache.request('a')
  handles[0].release()
  handles[0].release()
  handles[1].release()
  const replacement = cache.request('b')
  handles[5].release()
  await assert.rejects(handles[5].promise, /no longer requested/)
  assert.equal(started.get('a')!.signal.aborted, false)
  assert.equal(started.get('b')!.signal.aborted, false)
  assert.equal(replacement.promise, handles[1].promise)
  shared.release()
  await assert.rejects(shared.promise, /no longer requested/)
  assert.equal(started.get('a')!.signal.aborted, true)
  assert.deepEqual([...started.keys()], ['a', 'b', 'c', 'd', 'e'])
  for (const request of started.values()) request.finish()
  await Promise.all(handles.slice(1, 5).map((handle) => handle.promise))
  assert.equal(cache.lookup('a'), undefined)
  assert.equal(cache.lookup('e'), 'photo-e')
})

test('forget cancels an in-flight photo and late responses cannot evict or replace a new request', async () => {
  const slow = Promise.withResolvers<string>()
  let initial: AbortSignal | undefined
  const cache = createPhotoCache(async (_, signal) => {
    if (initial) return 'fresh'
    initial = signal
    return slow.promise
  })
  const old = cache.request('id')
  cache.forget('id')
  const fresh = cache.request('id')
  old.release()
  await assert.rejects(old.promise, /no longer requested/)
  assert.equal(initial?.aborted, true)
  assert.equal(await fresh.promise, 'fresh')
  slow.resolve('old')
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(cache.lookup('id'), 'fresh')
})
