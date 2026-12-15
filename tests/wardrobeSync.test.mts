import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshData, type Data } from '../src/stylist.ts'
import { createWardrobeSync, SaveError } from '../src/wardrobeSync.ts'

const STATE = 'forma-state'
const DEVICE = 'forma-device'
const PENDING = 'forma-sync-pending'
const isFailure = (kind: SaveError['kind']) => (error: unknown) =>
  error instanceof SaveError && error.kind === kind

// Each test owns a private disk, transport and device identity.
function fixture(account = false) {
  const disk = new Map<string, string>()
  const writes: string[] = []
  const sent: Data[] = []
  let devices = 0
  let reads = 0
  const driver = {
    blocked: '',
    async read(): Promise<unknown> {
      return null
    },
    async put(_snapshot: Data) {},
  }
  const open = () =>
    createWardrobeSync(
      {
        async getItem(key) {
          return disk.get(key) ?? null
        },
        async setItem(key, value) {
          if (key === driver.blocked) throw new Error('Storage full')
          writes.push(key)
          disk.set(key, value)
        },
        async removeItem(key) {
          if (key === driver.blocked) throw new Error('Storage unavailable')
          writes.push(key)
          disk.delete(key)
        },
      },
      () => 'device-' + ++devices,
      async () => {
        reads++
        return driver.read()
      },
      async (text) => {
        const snapshot = JSON.parse(text) as Data
        sent.push(snapshot)
        await driver.put(snapshot)
      },
      account,
    )
  return { disk, writes, sent, driver, open, reads: () => reads }
}

test('new and returning clean installs make no server requests or redundant writes', async () => {
  const { open, disk, reads, sent, writes } = fixture()
  const first = open()
  const [a, b] = await Promise.all([first.load(), first.load()])
  assert.deepEqual(a, b)
  assert.equal(first.device(), 'device-1')
  assert.equal(disk.get(DEVICE), first.device())
  assert.deepEqual(JSON.parse(disk.get(STATE)!), a)
  await first.persist(a)
  const next = open()
  const clean = await next.load()
  assert.deepEqual(clean, a)
  assert.equal(next.hasPendingSync(), false)
  await next.retrySync(clean)
  assert.deepEqual(writes, [DEVICE, STATE])
  assert.equal(reads(), 0)
  assert.equal(sent.length, 0)
})

test('missing local state must be recovered before a returning device can write', async () => {
  const { disk, open, driver, writes, sent, reads } = fixture()
  disk.set(DEVICE, 'returning')
  const client = open()
  driver.read = async () => {
    throw new Error('offline')
  }
  await assert.rejects(client.load(), /offline/)
  await assert.rejects(client.persist(freshData()), isFailure('local'))
  await assert.rejects(client.retrySync(freshData()), isFailure('local'))
  driver.read = async () => ({ error: 'invalid response' })
  await assert.rejects(client.load(), /Invalid wardrobe/)
  assert.deepEqual(writes, [])
  const real = { ...freshData(), name: 'Recovered', items: [] }
  driver.read = async () => real
  const [restored] = await Promise.all([client.load(), client.load()])
  assert.equal(client.device(), 'returning')
  assert.deepEqual(restored, real)
  assert.equal(reads(), 3)
  assert.deepEqual(writes, [STATE])
  assert.equal(sent.length, 0)
})

test('offline changes survive a restart and reconnect retries only the latest local state once', async () => {
  const { open, disk, driver, sent, reads } = fixture()
  const client = open()
  const original = await client.load()
  driver.put = async () => {
    throw new Error('offline')
  }
  const first = { ...original, name: 'First edit' }
  const second = { ...first, name: 'Second edit' }
  await assert.rejects(client.persist(first), isFailure('sync'))
  await assert.rejects(client.persist(second), isFailure('sync'))
  assert.equal(client.hasPendingSync(), true)
  assert.equal(disk.get(PENDING), client.device())
  assert.deepEqual(JSON.parse(disk.get(STATE)!), second)
  const restarted = open()
  assert.deepEqual(await restarted.load(), second)
  assert.equal(restarted.hasPendingSync(), true)
  driver.put = async () => {}
  await Promise.all([restarted.retrySync(first), restarted.retrySync(second)])
  await restarted.retrySync(original)
  assert.deepEqual(sent, [first, second, second])
  assert.equal(reads(), 0)
  assert.equal(disk.has(PENDING), false)
  assert.equal(restarted.hasPendingSync(), false)
})

test('a late acknowledgment cannot clear a newer edit, and slow PUTs do not block disk', async () => {
  const { open, disk, driver, sent } = fixture()
  const client = open()
  const initial = await client.load()
  const started = Promise.withResolvers<void>()
  const resume = Promise.withResolvers<void>()
  driver.put = async (data) => {
    if (data.name === 'First') {
      started.resolve()
      return resume.promise
    }
    throw new Error('offline')
  }
  const first = client.persist({ ...initial, name: 'First' })
  await started.promise
  const superseded = client.persist({ ...initial, name: 'Superseded' })
  const last = { ...initial, name: 'Last' }
  const latest = assert.rejects(client.persist(last), isFailure('sync'))
  await new Promise<void>((resolve) => setImmediate(resolve))
  assert.deepEqual(JSON.parse(disk.get(STATE)!), last)
  assert.equal(sent.length, 1)
  resume.resolve()
  await Promise.all([first, superseded, latest])
  assert.deepEqual(
    sent.map((s) => s.name),
    ['First', 'Last'],
  )
  assert.equal(disk.get(PENDING), client.device())
  assert.equal(client.hasPendingSync(), true)
})

test('local failures are distinct and retries preserve a previously unsynced wardrobe', async () => {
  const { open, disk, driver, sent } = fixture()
  const client = open()
  const original = await client.load()
  const first = { ...original, name: 'Keep me' }
  const next = { ...first, name: 'Newest edit' }
  driver.blocked = STATE
  await assert.rejects(client.persist(first), isFailure('local'))
  assert.equal(sent.length, 0)
  assert.equal(disk.has(PENDING), false)
  assert.deepEqual(JSON.parse(disk.get(STATE)!), original)
  driver.blocked = ''
  driver.put = async () => {
    throw new Error('offline')
  }
  await assert.rejects(client.retrySync(original), isFailure('sync'))
  driver.blocked = STATE
  await assert.rejects(client.persist(next), isFailure('local'))
  assert.equal(disk.get(PENDING), client.device())
  assert.deepEqual(JSON.parse(disk.get(STATE)!), first)
  driver.blocked = ''
  driver.put = async () => {}
  await client.retrySync(first)
  assert.deepEqual(sent, [first, next])
  assert.equal(client.hasPendingSync(), false)
})

test('a corrupt local record or a pending marker for a different installation is never pushed', async () => {
  const { disk, open, writes, sent } = fixture()
  disk.set(DEVICE, 'old')
  disk.set(STATE, '{')
  await assert.rejects(open().load())
  disk.set(STATE, JSON.stringify(freshData()))
  disk.set(PENDING, 'another-device')
  await assert.rejects(open().load())
  assert.equal(writes.length, 0)
  assert.equal(sent.length, 0)
})

test('members replace a stale cache, retain pending edits on conflict and remove clean copies', async () => {
  const { disk, driver, open, reads } = fixture(true)
  disk.set(DEVICE, 'member-device')
  disk.set(STATE, JSON.stringify({ ...freshData(), name: 'Stale' }))
  const current = { ...freshData(), name: 'Current' }
  driver.read = async () => current
  const member = open()
  assert.deepEqual(await member.load(), current)
  assert.equal(disk.has(STATE), false)
  const edited = { ...current, name: 'Changed' }
  driver.put = async () => {
    throw new SaveError('conflict')
  }
  await assert.rejects(member.persist(edited), isFailure('conflict'))
  const reopened = open()
  assert.deepEqual(await reopened.load(), edited)
  assert.equal(reads(), 1)
  assert.ok(reopened.hasPendingSync())
  driver.put = async () => {}
  await reopened.retrySync(edited)
  assert.equal(disk.has(PENDING), false)
  assert.equal(disk.has(STATE), false)
})

test('members cannot silently use a stale clean copy on account read failure', async () => {
  const { disk, driver, open, sent } = fixture(true)
  disk.set(STATE, JSON.stringify(freshData()))
  driver.read = async () => {
    throw new Error('unavailable')
  }
  const member = open()
  await assert.rejects(member.load(), /unavailable/)
  await assert.rejects(member.persist(freshData()), isFailure('local'))
  assert.equal(sent.length, 0)
})
