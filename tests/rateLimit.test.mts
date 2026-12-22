import { test } from 'node:test'
import assert from 'node:assert/strict'
import { overLimit, sendPatiently } from '../src/rateLimit.ts'

const reply = (status: number, retryAfter?: string) =>
  new Response(null, { status, headers: retryAfter ? { 'Retry-After': retryAfter } : {} })

async function send(replies: Response[]) {
  const waits: number[] = []
  const queue = [...replies]
  const response = await sendPatiently(
    async () => queue.shift()!,
    new AbortController().signal,
    async (seconds) => void waits.push(seconds),
  )
  return { status: response.status, waits, left: queue.length }
}

test('waits as long as the server asks, then sends the same request again', async () => {
  assert.deepEqual(await send([reply(429, '6'), reply(429, '2'), reply(200)]), {
    status: 200,
    waits: [6, 2],
    left: 0,
  })
})

test('returns at once when waiting would not help or no wait is named', async () => {
  for (const first of [reply(200), reply(500, '3'), reply(429), reply(429, '600'), reply(429, 'soon')])
    assert.deepEqual(await send([first, reply(200)]), { status: first.status, waits: [], left: 1 })
  assert.equal(overLimit(reply(429, '600')), true)
  assert.equal(overLimit(reply(429, '6')), false)
  assert.equal(overLimit(reply(503, '600')), false)
})

test('a cancelled request stops waiting', async () => {
  const controller = new AbortController()
  let calls = 0
  const waiting = sendPatiently(async () => (calls++, reply(429, '9')), controller.signal)
  setTimeout(() => controller.abort(new Error('closed')), 5)
  await assert.rejects(waiting, /closed/)
  assert.equal(calls, 1)
})
