import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freshData, type Data } from '../src/stylist.ts'
import { MEDIA_REMOVALS } from '../src/mediaCleanup.ts'
import { createWardrobeSync, SaveError } from '../src/wardrobeSync.ts'

const photo = 'eeeeeeee-0000-4000-8000-000000000001'
const model = 'dddddddd-0000-4000-8000-000000000002'
const unrelated = 'aaaaaaaa-0000-4000-8000-000000000003'
const piece = { ...freshData().items[0], id: 'my-shirt', photo, modelId: model }
const DEVICE = 'forma-device'
const STATE = 'forma-state'
const PENDING = 'forma-sync-pending'
const isFailure = (kind: SaveError['kind']) => (error: unknown) =>
  error instanceof SaveError && error.kind === kind

function fixture(account = true, guest = false) {
  const initial = { ...freshData(), items: guest ? [] : [piece] }
  const disk = new Map<string, string>([[DEVICE, 'this-device']])
  if (!account) disk.set(STATE, JSON.stringify(initial))
  const calls: string[] = []
  const driver = {
    state: structuredClone(initial) as Data,
    blocked: '',
    async put(_snapshot: Data) {},
    async remove(_id: string) {},
  }
  const open = () =>
    createWardrobeSync(
      {
        async getItem(key) {
          return disk.get(key) ?? null
        },
        async setItem(key, value) {
          if (key === driver.blocked) throw new Error('Storage full')
          disk.set(key, value)
        },
        async removeItem(key) {
          if (key === driver.blocked) throw new Error('Storage unavailable')
          disk.delete(key)
        },
      },
      () => 'new-device',
      async () => structuredClone(driver.state),
      async (snapshot) => {
        const data = JSON.parse(snapshot)
        calls.push('save')
        await driver.put(data)
        driver.state = data
      },
      account,
      {
        guest,
        async deleteFile(id) {
          calls.push(id)
          await driver.remove(id)
        },
      },
    )
  return { disk, calls, driver, open, initial }
}

for (const account of [true, false]) {
  test(
    (account ? 'member' : 'device') + ' offline removal waits for the latest save and survives reload',
    async () => {
      const { open, calls, disk, driver } = fixture(account)
      const client = open()
      const before = await client.load()
      const removed = { ...before, items: [] }
      driver.put = async () => {
        throw new Error('offline')
      }
      await assert.rejects(
        client.persist(removed, [photo, model, photo.toUpperCase(), unrelated, '../other']),
        isFailure('sync'),
      )
      assert.deepEqual(calls, ['save'])
      assert.deepEqual(JSON.parse(disk.get(MEDIA_REMOVALS)!), {
        device: 'this-device',
        ids: [photo, model],
      })
      driver.put = async () => {}
      const restarted = open()
      assert.deepEqual(await restarted.load(), removed)
      assert.ok(restarted.hasPendingSync())
      await Promise.all([restarted.retrySync(before), restarted.retrySync(removed)])
      assert.deepEqual(calls, ['save', 'save', photo, model])
      assert.deepEqual(driver.state, removed)
      assert.equal(disk.has(MEDIA_REMOVALS), false)
      assert.equal(restarted.hasPendingSync(), false)
    },
  )
}

test('partial deletion failure retries only the failed file, without another wardrobe save', async () => {
  const { open, calls, disk, driver } = fixture()
  const client = open()
  const before = await client.load()
  driver.remove = async (id) => {
    if (id === photo) throw new Error('offline')
  }
  await assert.rejects(client.persist({ ...before, items: [] }, [photo, model]), isFailure('cleanup'))
  assert.deepEqual(calls, ['save', photo, model])
  assert.equal(disk.has(PENDING), false)
  assert.equal(disk.has(STATE), false)
  assert.deepEqual(JSON.parse(disk.get(MEDIA_REMOVALS)!).ids, [photo])
  driver.remove = async () => {}
  const resumed = open()
  await resumed.retrySync(await resumed.load())
  assert.deepEqual(calls, ['save', photo, model, photo])
  assert.equal(resumed.hasPendingSync(), false)
})

test('a later wardrobe edit or another device can retain a photo in shopping history', async () => {
  const { open, calls, disk, driver } = fixture()
  const client = open()
  const before = await client.load()
  const retained = { ...piece, photo: photo.toUpperCase(), modelId: undefined }
  const shopping = [{ status: 'wish' as const, date: 0, piece: retained }]
  driver.remove = async () => {
    throw new Error('offline')
  }
  await assert.rejects(
    client.persist({ ...before, items: [], shopping }, [photo, model]),
    isFailure('cleanup'),
  )
  assert.deepEqual(calls, ['save', model])
  driver.state.items = [piece]
  const reopened = open()
  await reopened.retrySync(await reopened.load())
  assert.deepEqual(calls, ['save', model])
  assert.equal(disk.has(MEDIA_REMOVALS), false)
})

test('a stale response cannot remove files restored by a newer edit', async () => {
  const { open, calls, driver } = fixture()
  const client = open()
  const before = await client.load()
  const started = Promise.withResolvers<void>()
  const resume = Promise.withResolvers<void>()
  driver.put = async () => {
    started.resolve()
    await resume.promise
  }
  const first = client.persist({ ...before, items: [] }, [photo, model])
  await started.promise
  const undo = client.persist(before)
  resume.resolve()
  await Promise.all([first, undo])
  assert.deepEqual(calls, ['save', 'save'])
  assert.deepEqual(driver.state, before)
  assert.equal(client.hasPendingSync(), false)
})

test('local write failures, conflicts and corrupt pending data never authorize media deletion', async () => {
  const { open, calls, driver, disk } = fixture()
  const first = open()
  const before = await first.load()
  driver.blocked = STATE
  await assert.rejects(first.persist({ ...before, items: [] }, [photo]), isFailure('local'))
  assert.ok(disk.has(MEDIA_REMOVALS))
  assert.equal(disk.has(PENDING), false)
  driver.blocked = ''
  const second = open()
  await second.retrySync(await second.load())
  assert.deepEqual(calls, [])
  driver.put = async () => {
    throw new SaveError('conflict')
  }
  await assert.rejects(second.persist({ ...before, items: [] }, [photo]), isFailure('conflict'))
  assert.deepEqual(calls, ['save'])
  disk.set(STATE, JSON.stringify({ items: [], saved: [42] }))
  const backup = new Map(disk)
  const third = open()
  await assert.rejects(third.load(), /Invalid wardrobe/)
  await assert.rejects(third.retrySync(before), isFailure('local'))
  assert.deepEqual(calls, ['save'])
  assert.deepEqual(disk, backup)
})

test('wrong installations, mixed invalid IDs and broken cleanup records are ignored', async () => {
  const { disk, open, calls } = fixture()
  for (const invalid of [
    '{',
    JSON.stringify({ device: 'someone-else', ids: [unrelated] }),
    JSON.stringify({ device: 'this-device', ids: [unrelated, '../invalid'] }),
  ]) {
    disk.set(MEDIA_REMOVALS, invalid)
    const client = open()
    await client.retrySync(await client.load())
    assert.equal(client.hasPendingSync(), false)
    assert.deepEqual(calls, [])
  }
})

test('guests ignore private cleanup records and cannot store media on load or save', async () => {
  const { open, disk, calls, initial } = fixture(false, true)
  disk.set(MEDIA_REMOVALS, JSON.stringify({ device: 'this-device', ids: [unrelated] }))
  const guest = open()
  const before = await guest.load()
  assert.equal(guest.hasPendingSync(), false)
  const privateData = { ...before, items: [piece] }
  await assert.rejects(guest.persist(privateData, [photo]), isFailure('local'))
  assert.deepEqual(JSON.parse(disk.get(STATE)!), initial)
  disk.set(STATE, JSON.stringify(privateData))
  await assert.rejects(open().load(), /Invalid wardrobe/)
  assert.deepEqual(calls, [])
})

test('slow cleanup allows new wardrobe edits and rechecks references before the next file', async () => {
  const { open, calls, driver } = fixture()
  const client = open()
  const before = await client.load()
  const started = Promise.withResolvers<void>()
  const newer = Promise.withResolvers<void>()
  const finish = Promise.withResolvers<void>()
  driver.remove = async () => {
    started.resolve()
    await finish.promise
  }
  driver.put = async (data) => {
    if (data.items.length) newer.resolve()
  }
  const removal = client.persist({ ...before, items: [] }, [photo, model])
  await started.promise
  const keepModel = client.persist({ ...before, items: [{ ...piece, photo: undefined }] })
  await newer.promise
  finish.resolve()
  await Promise.all([removal, keepModel])
  assert.deepEqual(calls, ['save', photo, 'save'])
  assert.equal(client.hasPendingSync(), false)
})

test('interrupted cleanup checkpoints can be retried without repeating saved work', async () => {
  const { open, calls, disk, driver } = fixture()
  const client = open()
  const before = await client.load()
  driver.blocked = MEDIA_REMOVALS
  await assert.rejects(client.persist({ ...before, items: [] }, [photo]), isFailure('local'))
  assert.deepEqual(calls, [])
  assert.equal(disk.has(PENDING), false)
  driver.blocked = ''
  driver.remove = async () => {
    driver.blocked = MEDIA_REMOVALS
  }
  await assert.rejects(client.retrySync(before), isFailure('cleanup'))
  await assert.rejects(client.retrySync(before), isFailure('cleanup'))
  assert.ok(disk.has(MEDIA_REMOVALS))
  driver.blocked = ''
  await client.retrySync(before)
  assert.deepEqual(calls, ['save', photo])
  assert.equal(client.hasPendingSync(), false)
  assert.equal(disk.has(MEDIA_REMOVALS), false)
})
