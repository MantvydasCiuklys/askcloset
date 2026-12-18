import assert from 'node:assert/strict'
import { test } from 'node:test'
import { basicPiece } from '../src/basics.ts'
import { MEDIA_REMOVALS } from '../src/mediaCleanup.ts'
import { freshData, type Data } from '../src/stylist.ts'
import { createWardrobeSync, SaveError } from '../src/wardrobeSync.ts'

const device = 'forma-device'
const state = 'forma-state'
const pending = 'forma-sync-pending'
const photo = 'aaaaaaaa-0000-4000-8000-000000000001'
const modelId = 'bbbbbbbb-0000-4000-8000-000000000002'
const failure = (kind: SaveError['kind']) => (error: unknown) =>
  error instanceof SaveError && error.kind === kind

// Deterministic web lock scheduling, independent of Node's navigator version.
function webLocks() {
  const tails = new Map<string, Promise<void>>()
  return {
    request(key: string, _options: unknown, run: (lock: object) => Promise<unknown>) {
      const next = (tails.get(key) ?? Promise.resolve()).then(() => run({}))
      tails.set(
        key,
        next.then(
          () => {},
          () => {},
        ),
      )
      return next
    },
  } as unknown as LockManager
}

function fixture(guest = false, locks: LockManager | null = webLocks()) {
  const piece = guest
    ? basicPiece('tee', 'White', 'mine')
    : { ...freshData().items[0], id: 'mine', photo, modelId }
  const original: Data = {
    ...freshData(),
    items: [piece],
    shopping: [{ status: 'bought', piece, date: 1 }],
  }
  const disk = new Map([
    [device, 'shared'],
    [state, JSON.stringify(original)],
  ])
  const puts: Data[] = []
  const deletes: string[] = []
  const controls = {
    quota: '',
    async put(_data: Data) {},
    saved(_data: Data) {},
  }
  let sequence = 0
  const open = () =>
    createWardrobeSync(
      {
        async getItem(key) {
          return disk.get(key) ?? null
        },
        async setItem(key, value) {
          if (controls.quota === key) throw new Error('Storage full')
          disk.set(key, value)
          if (key === state) controls.saved(JSON.parse(value))
        },
        async removeItem(key) {
          disk.delete(key)
        },
      },
      () => String(++sequence),
      async () => {
        throw new Error('Unexpected remote read')
      },
      async (snapshot) => {
        if (guest) return
        const data = JSON.parse(snapshot)
        puts.push(data)
        await controls.put(data)
      },
      false,
      {
        guest,
        localTabs: true,
        locks,
        getAllKeys: async () => [...disk.keys()],
        async deleteFile(id) {
          deletes.push(id)
        },
      },
    )
  return { open, disk, puts, deletes, controls, original }
}

for (const guest of [false, true]) {
  for (const guarded of [false, true]) {
    test(
      (guest ? 'guest' : 'device') +
        (guarded ? ' with locks' : ' without locks') +
        ' merges preferences without restoring a deletion',
      async () => {
        const { open, disk, puts, deletes } = fixture(guest, guarded ? webLocks() : null)
        const a = open(),
          b = open()
        const first = await a.load(),
          before = await b.load()
        await a.persist({ ...first, items: [], shopping: [] }, guest ? [] : [photo, modelId])
        const stored = new Map(disk)
        await assert.rejects(b.persist({ ...before, name: 'Sam' }), failure('tab'))
        assert.deepEqual(disk, stored)
        assert.deepEqual(deletes, guest ? [] : [photo, modelId])
        assert.ok(b.hasVolatileEdits())
        const review = await b.reviewTabChanges()
        assert.deepEqual(review.mine, ['name'])
        assert.deepEqual(review.theirs, ['wardrobe'])
        assert.ok(review.canCombine)
        const next = await b.resolveTabChanges(review, 'combine')
        assert.deepEqual(next, { ...first, name: 'Sam', items: [], shopping: [] })
        assert.ok(!b.hasVolatileEdits())
        await b.retrySync(next)
        assert.equal(puts.length, guest ? 0 : 2)
        assert.deepEqual(await open().load(), next)
        assert.deepEqual(deletes, guest ? [] : [photo, modelId])
        assert.ok(!disk.has(pending))
      },
    )
  }
}

test('reject a conflicting draft and keep the saved wardrobe intact through explicit discard', async () => {
  const { open, disk, deletes, puts } = fixture()
  const a = open(),
    b = open()
  const original = await a.load()
  await b.load()
  const current = { ...original, items: original.items.map((p) => ({ ...p, name: 'New details' })) }
  await a.persist(current)
  await assert.rejects(
    b.persist({ ...original, items: [], shopping: [] }, [photo, modelId]),
    failure('tab'),
  )
  const review = await b.reviewTabChanges()
  assert.deepEqual(review.conflicts, ['wardrobe'])
  assert.equal(review.canCombine, false)
  assert.ok(!disk.has(MEDIA_REMOVALS))
  await assert.rejects(b.resolveTabChanges({ ...review, canCombine: true }, 'combine'), failure('tab'))
  const adopted = await b.resolveTabChanges(await b.reviewTabChanges(), 'discard')
  await b.retrySync(adopted)
  assert.deepEqual(adopted, current)
  assert.deepEqual(puts, [current])
  assert.deepEqual(deletes, [])
})

test('every decision rechecks the reviewed disk copy and current draft', async () => {
  const { open, original } = fixture(true)
  const a = open(),
    b = open()
  await Promise.all([a.load(), b.load()])
  await a.persist({ ...original, preference: 'Classic' })
  await assert.rejects(b.persist({ ...original, name: 'Sam' }), failure('tab'))
  const review = await b.reviewTabChanges()
  await a.persist({ ...original, preference: 'Minimal' })
  await assert.rejects(b.resolveTabChanges(review, 'combine'), failure('tab'))
  const second = await b.reviewTabChanges()
  await assert.rejects(b.persist({ ...original, name: 'Rae' }), failure('tab'))
  await assert.rejects(b.resolveTabChanges(second, 'discard'), failure('tab'))
  const next = await b.resolveTabChanges(await b.reviewTabChanges(), 'combine')
  assert.equal(next.preference, 'Minimal')
  assert.equal(next.name, 'Rae')
})

test('quota failure while combining preserves the other tab’s complete pending edit', async () => {
  const { open, original, disk, controls } = fixture()
  const a = open(),
    b = open()
  await Promise.all([a.load(), b.load()])
  controls.put = async () => {
    throw new Error('Offline')
  }
  await assert.rejects(a.persist({ ...original, preference: 'Elegant' }), failure('sync'))
  const saved = new Map(disk)
  await assert.rejects(b.persist({ ...original, occasion: 'Travel' }), failure('tab'))
  const review = await b.reviewTabChanges()
  controls.quota = state
  await assert.rejects(b.resolveTabChanges(review, 'combine'), failure('local'))
  assert.deepEqual(disk, saved)
  assert.ok(b.hasVolatileEdits())
  controls.quota = ''
  const next = await b.resolveTabChanges(review, 'combine')
  assert.equal(next.preference, 'Elegant')
  assert.equal(next.occasion, 'Travel')
  assert.equal(disk.get(pending), 'shared')
  assert.deepEqual(await open().load(), next)
})

test('a slow device PUT cannot overtake a newer save or clear its pending marker', async () => {
  const { open, original, disk, controls, puts } = fixture()
  const a = open()
  await a.load()
  const started = Promise.withResolvers<void>(),
    complete = Promise.withResolvers<void>()
  const later = Promise.withResolvers<void>(),
    finish = Promise.withResolvers<void>()
  controls.put = async (data) => {
    if (data.name === 'First') {
      started.resolve()
      await complete.promise
    } else await finish.promise
  }
  const first = a.persist({ ...original, name: 'First' })
  await started.promise
  const b = open()
  const current = await b.load()
  controls.saved = () => later.resolve()
  const second = b.persist({ ...current, name: 'Second' })
  await later.promise
  assert.equal(puts.length, 1)
  complete.resolve()
  await first
  assert.equal(disk.get(pending), 'shared')
  finish.resolve()
  await second
  assert.deepEqual(
    puts.map((p) => p.name),
    ['First', 'Second'],
  )
  assert.equal(disk.has(pending), false)
})

test('invalid snapshots and changed device identity cannot be merged or replaced', async () => {
  const { open, disk, original } = fixture(true)
  const a = open()
  await a.load()
  disk.set(state, JSON.stringify({ ...original, items: [{ ...original.items[0], photo }] }))
  await assert.rejects(a.persist({ ...original, name: 'Sam' }), failure('tab'))
  await assert.rejects(a.reviewTabChanges(), failure('local'))
  disk.set(device, 'another installation')
  await assert.rejects(a.reviewTabChanges(), failure('local'))
  assert.ok(disk.get(state)!.includes(photo))
})

test('older normalized snapshots compare against the original raw local record', async () => {
  const { open, disk } = fixture()
  disk.set(state, JSON.stringify({ items: [{ id: 'tee' }] }))
  const first = open()
  const before = await first.load()
  await first.persist({ ...before, name: 'New name' })
  assert.equal((await open().load()).name, 'New name')
})

for (const choice of ['mine', 'theirs'] as const) {
  test(
    'selecting ' + choice + ' resolves only the disputed field and preserves all other edits',
    async () => {
      const { open, original, deletes, puts } = fixture()
      const a = open(),
        b = open()
      await Promise.all([a.load(), b.load()])
      await a.persist({ ...original, name: 'Ren', items: [], shopping: [] }, [photo, modelId])
      await assert.rejects(
        b.persist({ ...original, name: 'Sam', preference: 'Classic' }),
        failure('tab'),
      )
      const review = await b.reviewTabChanges()
      assert.ok(review.canKeepMine)
      assert.equal(review.combinedCount, 0)
      assert.deepEqual(review.conflicts, ['name'])
      assert.equal(review.mineValues.name, 'Sam')
      assert.equal(review.theirsValues.name, 'Ren')
      // Resolution must use the snapshots held by the sync service, never UI data.
      review.mineValues.name = 'Changed outside review'
      const accepted = await b.resolveTabChanges(review, choice)
      assert.equal(accepted.name, choice === 'mine' ? 'Sam' : 'Ren')
      assert.equal(accepted.preference, 'Classic')
      assert.deepEqual(accepted.items, [])
      assert.deepEqual(accepted.shopping, [])
      await b.retrySync(accepted)
      assert.deepEqual(puts.at(-1), accepted)
      assert.deepEqual(deletes, [photo, modelId])
    },
  )
}

test('two concurrent writes without Web Locks preserve a complete edit and a reviewable draft', async () => {
  const { open, original, disk } = fixture(true, null)
  const a = open(),
    b = open()
  await Promise.all([a.load(), b.load()])
  const results = await Promise.allSettled([
    a.persist({ ...original, name: 'Rae' }),
    b.persist({ ...original, preference: 'Minimal' }),
  ])
  assert.equal(results.filter((r) => r.status === 'rejected' && failure('tab')(r.reason)).length, 1)
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
  const stale = results[0].status === 'rejected' ? a : b
  assert.ok(stale.hasVolatileEdits())
  const accepted = await stale.resolveTabChanges(await stale.reviewTabChanges(), 'combine')
  await stale.retrySync(accepted)
  assert.equal(accepted.name, 'Rae')
  assert.equal(accepted.preference, 'Minimal')
  assert.deepEqual(await open().load(), accepted)
  assert.ok(![...disk.keys()].some((key) => key.startsWith('forma-tab-')))
})
