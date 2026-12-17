import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { getEventListeners } from 'node:events'
import { requestWithDeadline } from '../src/requestDeadline.ts'
import { createPhotoCache } from '../src/photoCache.ts'

function clock(t: TestContext) {
  let index = 0
  const timers = new Map<number, () => void>()
  t.mock.method(globalThis, 'setTimeout', (callback: () => void) => {
    timers.set(++index, callback)
    return index
  })
  t.mock.method(globalThis, 'clearTimeout', (id: number) => timers.delete(id))
  return {
    expire() {
      const first = timers.values().next().value
      assert.ok(first)
      first()
    },
    count: () => timers.size,
  }
}

function stream() {
  let source!: ReadableStreamDefaultController<Uint8Array>
  let cancelled = false
  const response = new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        source = controller
      },
      cancel() {
        cancelled = true
      },
    }),
    { headers: { etag: '"version"', 'content-type': 'application/json' } },
  )
  return {
    response,
    source,
    write: (chunk: string) => source.enqueue(new TextEncoder().encode(chunk)),
    cancelled: () => cancelled,
  }
}

test('cancel before dispatch and timeout while obtaining a session never wait on a stalled provider', async (t) => {
  const timers = clock(t)
  const cancelled = new AbortController()
  cancelled.abort()
  await assert.rejects(
    requestWithDeadline(async () => assert.fail('dispatched'), 100, cancelled.signal),
    { name: 'AbortError' },
  )
  const pending = Promise.withResolvers<Response>()
  const user = new AbortController()
  const request = requestWithDeadline(async () => pending.promise, 100, user.signal)
  timers.expire()
  await assert.rejects(request, { name: 'AbortError' })
  pending.resolve(new Response(null, { status: 204 }))
  assert.equal(timers.count(), 0)
  assert.equal(getEventListeners(user.signal, 'abort').length, 0)
})

test('the deadline covers a stalled JSON body long after headers have arrived', async (t) => {
  const timers = clock(t)
  const input = stream()
  const response = await requestWithDeadline(async () => input.response, 100)
  assert.equal(response.headers.get('etag'), '"version"')
  input.write('{"partial":')
  const result = response.json()
  timers.expire()
  await assert.rejects(result, { name: 'AbortError' })
  assert.ok(input.cancelled())
  assert.equal(timers.count(), 0)
})

test('cancelling an active model read stops the source and releases its listener', async (t) => {
  const timers = clock(t)
  const input = stream()
  const user = new AbortController()
  let outgoing!: AbortSignal
  const response = await requestWithDeadline(
    async (signal) => {
      outgoing = signal
      return input.response
    },
    100,
    user.signal,
  )
  const result = response.arrayBuffer()
  user.abort()
  await assert.rejects(result, { name: 'AbortError' })
  assert.ok(outgoing.aborted)
  assert.ok(input.cancelled())
  assert.equal(getEventListeners(user.signal, 'abort').length, 0)
  assert.equal(timers.count(), 0)
})

test('streams deliver chunks before completion and clean up on success or read failure', async (t) => {
  const timers = clock(t)
  const user = new AbortController()
  const ok = stream()
  const response = await requestWithDeadline(async () => ok.response, 100, user.signal)
  const reader = response.body!.getReader()
  ok.write('first')
  assert.equal(new TextDecoder().decode((await reader.read()).value), 'first')
  assert.equal(timers.count(), 1)
  ok.write('second')
  ok.source.close()
  assert.equal(new TextDecoder().decode((await reader.read()).value), 'second')
  assert.ok((await reader.read()).done)
  assert.equal(timers.count(), 0)
  const broken = stream()
  const text = (await requestWithDeadline(async () => broken.response, 100, user.signal)).text()
  broken.source.error(new Error('interrupted'))
  await assert.rejects(text, /interrupted/)
  assert.equal(timers.count(), 0)
  assert.equal(getEventListeners(user.signal, 'abort').length, 0)
})

test('empty acknowledgments and handled statuses preserve their headers and failure semantics', async (t) => {
  const timers = clock(t)
  for (const status of [204, 205, 409]) {
    const input = new Response(null, { status, headers: { etag: '"confirmed"' } })
    assert.equal(await requestWithDeadline(async () => input, 100), input)
  }
  // Chromium's fetch can expose a non-null empty stream for a 204 or 205.
  for (const status of [204, 205]) {
    const input = new Response(null, { status, headers: { etag: '"confirmed"' } })
    Object.defineProperty(input, 'body', {
      value: new ReadableStream({ start: (sink) => sink.close() }),
    })
    const response = await requestWithDeadline(async () => input, 100)
    assert.equal(response, input)
    assert.equal(response.headers.get('etag'), '"confirmed"')
  }
  const conflict = new Error('conflict')
  let active!: AbortSignal
  await assert.rejects(
    requestWithDeadline(async (signal) => {
      active = signal
      throw conflict
    }, 100),
    (e) => e === conflict,
  )
  assert.ok(active.aborted)
  assert.equal(timers.count(), 0)
})

test('a stalled photo deadline frees a download slot for the next garment', async (t) => {
  const timers = clock(t)
  const incoming = Array.from({ length: 5 }, stream)
  let started = 0
  const photos = createPhotoCache(async (id) => {
    const response = await requestWithDeadline(async () => {
      started++
      return incoming[Number(id)].response
    }, 100)
    return response.text()
  })
  const readers = incoming.map((_, i) => photos.request(String(i)))
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(started, 4)
  timers.expire()
  await assert.rejects(readers[0].promise, { name: 'AbortError' })
  assert.equal(started, 5)
  for (const item of incoming.slice(1)) {
    item.write('photo')
    item.source.close()
  }
  await Promise.all(readers.slice(1).map((job) => job.promise))
  assert.equal(timers.count(), 0)
})
