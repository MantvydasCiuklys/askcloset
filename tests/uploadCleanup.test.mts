import assert from 'node:assert/strict'
import { test } from 'node:test'
import { freshData, type Data } from '../src/stylist.ts'
import { UPLOAD_PREFIX, uploadReceipts } from '../src/uploadCleanup.ts'
import { createWardrobeSync, SaveError } from '../src/wardrobeSync.ts'

const first = 'aaaaaaaa-0000-4000-8000-000000000001'
const second = 'bbbbbbbb-0000-4000-8000-000000000002'
const photo = { ...freshData().items[0], photo: first, modelId: second }
const bought = { piece: photo, status: 'bought' as const, date: 42 }
const receipt = (id: string) => UPLOAD_PREFIX + id

function fixture(member = true, locks?: LockManager | null) {
  const disk = new Map<string, string>([['forma-device', 'installation']])
  const calls: string[] = []
  const server = {
    state: { ...freshData(), items: [] } as Data,
    offline: false,
    conflict: false,
    blocked: '',
  }
  const storage = {
    async getAllKeys() {
      return [...disk.keys()]
    },
    async getItem(key: string) {
      return disk.get(key) ?? null
    },
    async setItem(key: string, value: string) {
      if (key === server.blocked) throw new Error('No storage')
      disk.set(key, value)
    },
    async removeItem(key: string) {
      if (key === server.blocked) throw new Error('No storage')
      disk.delete(key)
    },
  }
  let devices = 0
  const open = () =>
    createWardrobeSync(
      storage,
      () => 'replacement-' + ++devices,
      async () => structuredClone(server.state),
      async (snapshot) => {
        if (server.conflict) throw new SaveError('conflict')
        if (server.offline) throw new Error('No network')
        server.state = JSON.parse(snapshot)
      },
      member,
      {
        locks,
        getAllKeys: storage.getAllKeys,
        async deleteFile(id) {
          calls.push(id)
          if (server.offline) throw new Error('No network')
          assert.ok(!JSON.stringify(server.state).includes(id))
        },
      },
    )
  return { calls, server, disk, storage, open }
}

for (const member of [true, false]) {
  test(
    (member ? 'account' : 'device') + ' failed batch and model rollbacks survive restart',
    async () => {
      const { calls, disk, server, open } = fixture(member)
      const client = open()
      await client.load()
      await client.createdUpload!(first)
      await client.createdUpload!(second)
      server.offline = true
      await Promise.all([first, second].map((id) => assert.rejects(client.abandonUpload(id))))
      assert.deepEqual(calls, [first, second])
      assert.equal(disk.get(receipt(first)), 'installation')
      assert.equal(disk.get(receipt(second)), 'installation')
      assert.ok(!disk.has('forma-sync-pending'))
      server.offline = false
      const next = open()
      await next.retrySync(await next.load())
      assert.deepEqual(calls, [first, second, first, second])
      assert.ok(!disk.has(receipt(first)) && !disk.has(receipt(second)))
      assert.ok(!next.hasPendingSync())
    },
  )
}

test('connection recovery retries an abandoned upload, never another live or unknown id', async () => {
  const { calls, disk, server, open } = fixture()
  const client = open()
  const initial = await client.load()
  await client.createdUpload!(first)
  await client.createdUpload!(second)
  await client.abandonUpload('unowned')
  server.offline = true
  await assert.rejects(client.abandonUpload(second))
  server.offline = false
  await client.retryUploads()
  assert.deepEqual(calls, [second, second])
  assert.ok(disk.has(receipt(first)) && !disk.has(receipt(second)))
  await client.persist({ ...initial, items: [{ ...photo, modelId: undefined }] })
  assert.ok(!disk.has(receipt(first)))
  assert.deepEqual(calls, [second, second])
})

test('a conflict keeps pending files until confirmed discard and a fresh account read', async () => {
  const { calls, server, disk, open } = fixture()
  const client = open()
  const initial = await client.load()
  await client.createdUpload!(first)
  await client.createdUpload!(second)
  server.conflict = true
  await assert.rejects(client.persist({ ...initial, shopping: [bought] }))
  const next = open()
  const edit = await next.load()
  await assert.rejects(next.retrySync(edit))
  assert.deepEqual(calls, [])
  await next.discardPending()
  assert.ok(!disk.has('forma-state') && !disk.has('forma-sync-pending'))
  assert.deepEqual(calls, [])
  // A newer change on another device retained the photo but dropped the model.
  server.state.shopping = [{ ...bought, piece: { ...photo, modelId: undefined } }]
  const refreshed = open()
  await refreshed.retrySync(await refreshed.load())
  assert.deepEqual(calls, [second])
  assert.ok(!disk.has(receipt(first)) && !disk.has(receipt(second)))
})

test('one tab cannot discard or delete a newer pending copy in another tab', async () => {
  const { calls, server, disk, open } = fixture()
  const client = open()
  const initial = await client.load()
  server.conflict = true
  await client.createdUpload!(first)
  await assert.rejects(client.persist({ ...initial, items: [photo] }))
  const other = open()
  const edited = { ...(await other.load()), name: 'Other tab' }
  await assert.rejects(other.persist(edited))
  await assert.rejects(client.discardPending(), (e) => e instanceof SaveError && e.kind === 'conflict')
  assert.deepEqual(JSON.parse(disk.get('forma-state')!), edited)
  assert.ok(disk.has('forma-sync-pending') && disk.has(receipt(first)))
  assert.deepEqual(calls, [])
})

test('quota failure exposes volatile edits, retry commits both media without deleting them', async () => {
  const { calls, server, disk, open } = fixture()
  const client = open()
  const initial = await client.load()
  await client.createdUpload!(first)
  await client.createdUpload!(second)
  server.blocked = 'forma-state'
  await assert.rejects(client.persist({ ...initial, items: [photo], shopping: [bought] }))
  assert.ok(client.hasVolatileEdits())
  await client.retryUploads()
  assert.deepEqual(calls, [])
  server.blocked = ''
  await client.retrySync(initial)
  assert.ok(!client.hasVolatileEdits())
  assert.ok(!disk.has(receipt(first)) && !disk.has(receipt(second)))
  assert.deepEqual(server.state.items, [photo])
  assert.deepEqual(calls, [])
})

test('bad or unrelated receipts do not authorize a deletion, including after installation changes', async () => {
  const { calls, storage, disk, open } = fixture()
  disk.set(receipt('invalid'), 'installation')
  disk.set('another-account:' + receipt(first), 'installation')
  disk.set(receipt(second), 'different installation')
  assert.equal((await uploadReceipts(storage, 'installation')).size, 0)
  const client = open()
  await client.load()
  await client.createdUpload!(first)
  disk.set('forma-device', 'replaced')
  await assert.rejects(client.abandonUpload(first))
  assert.deepEqual(calls, [])
  const next = open()
  await next.retrySync(await next.load())
  assert.deepEqual(calls, [])
})

test('a browser without locks retries only uploads explicitly abandoned by their creator', async () => {
  const { calls, server, open, disk } = fixture(true, null)
  const client = open()
  await client.load()
  await client.createdUpload!(first)
  await client.createdUpload!(second)
  server.offline = true
  await assert.rejects(client.abandonUpload(first))
  server.offline = false
  const next = open()
  await next.retrySync(await next.load())
  assert.deepEqual(calls, [first, first])
  assert.ok(disk.has(receipt(second)))
})

test('a live batch in another tab is protected, then its receipts can be recovered after a crash', async () => {
  const occupied = new Set<string>()
  const locks = {
    async request(key, options, task) {
      if (options.mode === 'shared') {
        occupied.add(key)
        await task({})
        occupied.delete(key)
      } else await task(occupied.has(key) ? null : {})
    },
  } as LockManager
  const { calls, open, disk } = fixture(true, locks)
  const firstTab = open()
  await firstTab.load()
  await firstTab.createdUpload!(first)
  const secondTab = open()
  await secondTab.retrySync(await secondTab.load())
  assert.deepEqual(calls, [])
  assert.ok(disk.has(receipt(first)))
  occupied.clear() // closing a tab releases all of its browser locks.
  const thirdTab = open()
  await thirdTab.retrySync(await thirdTab.load())
  assert.deepEqual(calls, [first])
  assert.ok(!disk.has(receipt(first)))
})

test('concurrent first opens share a recovery key even when the remote reply is late', async () => {
  const { disk, open, server } = fixture()
  disk.delete('forma-device')
  const a = open(),
    b = open()
  const [original] = await Promise.all([a.load(), b.load()])
  assert.equal(a.device(), b.device())
  assert.equal(disk.get('forma-device'), a.device())
  server.offline = true
  await assert.rejects(a.persist({ ...original, name: 'First edit' }))
  assert.equal((await open().load()).name, 'First edit')
})

test('an upload that cannot be journaled rolls back without disturbing an older pending edit', async () => {
  const { calls, server, open, disk } = fixture()
  const client = open()
  const data = await client.load()
  server.offline = true
  await assert.rejects(client.persist({ ...data, items: [{ ...photo, modelId: undefined }] }))
  server.offline = false
  server.blocked = receipt(second)
  await assert.rejects(client.createdUpload!(second))
  assert.deepEqual(calls, [second])
  assert.ok(disk.has('forma-sync-pending'))
  await client.retrySync(data)
  assert.equal(server.state.items[0].photo, first)
})

test('interrupted receipt retirement retries without deleting a committed upload', async () => {
  const { calls, server, open, disk } = fixture()
  const client = open()
  const original = await client.load()
  await client.createdUpload!(first)
  server.blocked = receipt(first)
  await assert.rejects(client.persist({ ...original, items: [photo] }))
  assert.ok(client.hasPendingSync())
  server.blocked = ''
  await client.retrySync(original)
  assert.deepEqual(calls, [])
  assert.ok(!disk.has(receipt(first)) && !client.hasPendingSync())
})

test('a conflicting edit in another tab preserves queued removal of an older photo', async () => {
  const { calls, server, open, disk } = fixture()
  server.state.items = [
    { ...photo, modelId: undefined },
    { ...photo, id: 'second', photo: second, modelId: undefined },
  ]
  const a = open(),
    b = open()
  const original = await a.load()
  await b.load()
  server.blocked = 'forma-media-removals'
  await assert.rejects(a.persist({ ...original, items: original.items.slice(1) }, [first]))
  server.blocked = ''
  server.offline = true
  await assert.rejects(a.retrySync(original))
  server.offline = false
  server.conflict = true
  await assert.rejects(b.persist({ ...original, items: original.items.slice(0, 1) }, [second]))
  assert.deepEqual(new Set(JSON.parse(disk.get('forma-media-removals')!).ids), new Set([first, second]))
  assert.deepEqual(calls, [])
})

test('further edits in a second tab restore the pending marker after a confirmed discard', async () => {
  const { server, open, disk, calls } = fixture()
  const a = open()
  const original = await a.load()
  await a.createdUpload!(first)
  server.conflict = true
  await assert.rejects(a.persist({ ...original, items: [photo] }))
  const b = open()
  const previous = await b.load()
  await a.discardPending()
  await assert.rejects(b.persist({ ...previous, name: 'Still editing' }))
  assert.equal(disk.get('forma-sync-pending'), b.device())
  const restored = await open().load()
  assert.equal(restored.name, 'Still editing')
  assert.equal(restored.items[0].photo, first)
  assert.deepEqual(calls, [])
})

test('a quota error in a stale tab cannot clear the first tab’s upload recovery marker', async () => {
  const { server, open, disk, calls } = fixture()
  const a = open(),
    b = open()
  const initial = await a.load()
  await b.load()
  await a.createdUpload!(first)
  server.conflict = true
  await assert.rejects(a.persist({ ...initial, items: [photo] }))
  server.blocked = 'forma-state'
  await assert.rejects(b.persist({ ...initial, name: 'Another tab' }))
  assert.equal(disk.get('forma-sync-pending'), a.device())
  assert.equal((await open().load()).items[0].photo, first)
  assert.deepEqual(calls, [])
})
