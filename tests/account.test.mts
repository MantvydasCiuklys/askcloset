import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initializeAccount } from '../src/account.ts'

test('web loads the site’s production issuer and rejects mismatched origins or key types', async (t) => {
  const site = 'https://app.example.test'
  const config = {
    enabled: true,
    origins: [site],
    issuer: 'https://clerk.app.example.test',
    publishableKey: 'pk_live_mock',
  }
  Object.assign(globalThis, {
    location: new URL(site),
    window: {
      Clerk: { load: async () => {}, addListener() {} },
      __internal_ClerkUICtor: {},
      addEventListener() {},
    },
  })
  t.after(() => {
    Reflect.deleteProperty(globalThis, 'window')
    Reflect.deleteProperty(globalThis, 'location')
  })
  t.mock.method(globalThis, 'fetch', async () => Response.json(config))
  assert.equal((await initializeAccount('')).kind, 'demo')
  config.origins.push('https://other.example.test')
  await assert.rejects(initializeAccount(''), /do not match/)
  config.origins.pop()
  config.issuer = 'https://clerk.other.example.test'
  await assert.rejects(initializeAccount(''), /do not match/)
  config.issuer = 'https://mock.clerk.accounts.dev'
  await assert.rejects(initializeAccount(''), /do not match/)
  config.publishableKey = 'pk_test_mock'
  assert.equal((await initializeAccount('')).kind, 'demo')
})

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
