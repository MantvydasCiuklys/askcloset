import assert from 'node:assert/strict'
import { getEventListeners } from 'node:events'
import { test } from 'node:test'
import { initializeAccount } from '../src/account.ts'

const site = 'https://app.example.test'
const config = {
  enabled: true,
  origins: [site],
  issuer: 'https://clerk.app.example.test',
  publishableKey: 'pk_live_mock',
}
const scope = (id: string) => 'clerk:' + id.repeat(64)

for (const stage of ['config', 'config body', 'token', 'session', 'session body']) {
  test('a stalled ' + stage + ' fails closed and cannot affect the next member', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const paused = Promise.withResolvers<void>()
    const resume = Promise.withResolvers<void>()
    const steps: string[] = []
    async function step<T>(name: string, value: T) {
      steps.push(name)
      if (name === stage && !steps.includes('retry')) {
        paused.resolve()
        await resume.promise // Deliberately ignore cancellation.
      }
      return value
    }

    const listeners = new Set<() => void>()
    const member = (id: string) => ({
      user: { id },
      session: { id: 'session-' + id, getToken: () => step('token', id) },
    })
    const Clerk = {
      ...member('A'),
      load: () => step('SDK', undefined),
      addListener(listener: () => void) {
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
    }
    const window = Object.assign(new EventTarget(), { Clerk, __internal_ClerkUICtor: {} })
    const location = Object.assign(new URL(site), { reload: t.mock.fn() })
    Object.assign(globalThis, { window, location, document: { body: { style: {} } } })
    t.after(() => {
      for (const key of ['window', 'location', 'document']) Reflect.deleteProperty(globalThis, key)
    })

    const signals = new Set<AbortSignal>()
    t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
      assert.equal(options.redirect, 'error')
      assert.equal(options.cache, 'no-store')
      signals.add(options.signal!)
      if (url === '/api/auth/config') {
        assert.equal(options.headers, undefined)
        return step('config', { ok: true, json: () => step('config body', config) })
      }
      const id = Clerk.user.id
      assert.equal(url, '/api/auth/session')
      assert.deepEqual(options.headers, { Authorization: 'Bearer ' + id })
      return step('session', { ok: true, json: () => step('session body', { scope: scope(id) }) })
    })
    const pending = initializeAccount('')
    await paused.promise
    const queued = [...listeners]
    t.mock.timers.tick(20_000)
    await assert.rejects(pending, /timed out/)
    assert.equal(signals.size, 1)
    assert.ok([...signals][0].aborted)
    assert.equal(listeners.size, 0)
    assert.equal(getEventListeners(window, 'pageshow').length, 0)

    steps.push('retry')
    Object.assign(Clerk, member('B'))
    const account = await initializeAccount('')
    assert.equal(account.kind, 'member')
    assert.equal(account.scope, scope('B'))
    const completed = [...steps]
    resume.resolve()
    await new Promise((resolve) => setImmediate(resolve))
    assert.deepEqual(steps, completed)
    // An already queued notification from A must not reload B's document.
    for (const callback of queued) callback()
    t.mock.timers.tick(20_000)
    assert.equal(location.reload.mock.callCount(), 0)
    assert.equal(listeners.size, 1)
    assert.equal(getEventListeners(window, 'pageshow').length, 1)
    assert.deepEqual(await account.headers(), {
      Authorization: 'Bearer B',
      'X-Account-Scope': scope('B'),
    })
  })
}

test('native also times out on an unresponsive settings body and retries with a fresh config', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const reading = Promise.withResolvers<void>()
  const body = Promise.withResolvers<unknown>()
  const signIn = t.mock.fn()
  let calls = 0
  t.mock.method(globalThis, 'fetch', async () => {
    if (++calls > 1) return Response.json({ enabled: true })
    return {
      ok: true,
      json() {
        reading.resolve()
        return body.promise
      },
    }
  })
  const first = initializeAccount(site, signIn)
  await reading.promise
  t.mock.timers.tick(20_000)
  await assert.rejects(first, /timed out/)
  body.resolve({ enabled: false })
  assert.equal((await initializeAccount(site, signIn)).kind, 'demo')
  assert.equal(signIn.mock.callCount(), 0)
})
