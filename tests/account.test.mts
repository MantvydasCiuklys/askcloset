import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initializeAccount } from '../src/account.ts'

test('native keeps legacy mode only before activation and never loads web Clerk or sends device proof', async (t) => {
  let response = Response.json({ enabled: false })
  let notices = 0
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, 'https://local.test/api/auth/config')
    assert.equal(init.redirect, 'error')
    assert.equal(init.headers, undefined)
    return response
  })
  const start = () =>
    initializeAccount('https://local.test', () => {
      notices++
    })
  assert.equal((await start()).kind, 'legacy')
  response = Response.json({ enabled: true })
  const demo = await start()
  assert.equal(demo.kind, 'demo')
  demo.signIn()
  assert.equal(notices, 1)
  response = Response.json({})
  await assert.rejects(start(), /Invalid account settings/)
  response = new Response(null, { status: 503 })
  await assert.rejects(start(), /unavailable/)
})
