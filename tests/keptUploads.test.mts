import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createKeptUploads } from '../src/keptUploads.ts'

function fixture(failures: Record<string, number> = {}) {
  const sent: string[] = []
  const removed: string[] = []
  const uploads = createKeptUploads(
    async (image) => {
      sent.push(image)
      if (failures[image]) {
        failures[image]--
        throw new Error(image === 'full' ? 'full' : 'offline')
      }
      return 'id-' + image
    },
    async (id) => removed.push(id),
    (error) => (error as Error).message !== 'full',
    async () => {},
  )
  return { uploads, sent, removed }
}

test('a dropped photo is sent once more, and a retry skips the finished ones', async () => {
  const { uploads, sent, removed } = fixture({ b: 1, c: 2 })
  assert.equal(await uploads.send('a'), 'id-a')
  assert.equal(await uploads.send('b'), 'id-b')
  await assert.rejects(uploads.send('c'))
  for (const image of ['a', 'b', 'c']) assert.equal(await uploads.send(image), 'id-' + image)
  assert.deepEqual(sent, ['a', 'b', 'b', 'c', 'c', 'c'])
  await uploads.commit(['id-a', 'id-b', 'id-c'])
  await uploads.close()
  assert.deepEqual(removed, [])
})

test('full storage is not retried, and photos left out are removed from the server', async () => {
  const { uploads, sent, removed } = fixture({ full: 1 })
  await uploads.send('a')
  await uploads.send('b')
  await assert.rejects(uploads.send('full'))
  assert.deepEqual(sent, ['a', 'b', 'full'])
  await uploads.commit(['id-b'])
  assert.deepEqual(removed, ['id-a'])
})

test('closing the review removes what it uploaded, including a photo still on its way', async () => {
  const { uploads, removed } = fixture()
  await uploads.send('a')
  const late = uploads.send('b')
  await uploads.close()
  await late
  assert.deepEqual(removed, ['id-a', 'id-b'])
})
