import assert from 'node:assert/strict'
import test from 'node:test'
import type { Capture } from '../src/capture.ts'
import { reuseBatchRecognition } from '../src/batchRecognition.ts'

const size = { width: 1200, height: 900 }
const shot = (original: string, id: string): Capture => ({
  original,
  cutout: 'cut-' + id,
  piece: { id, name: 'Tee', color: 'Black', style: 'Casual', material: 'Cotton', category: 'Tops' },
})

test('reuse exact photos within one selection, preserving individual IDs and edits in a group', async () => {
  const controller = new AbortController()
  let calls = 0,
    ids = 0
  const check = () =>
    reuseBatchRecognition(
      async (original) => {
        calls++
        const outfit = [shot(original, 'top'), shot(original, 'layer')]
        return { ...outfit[0], outfit }
      },
      () => String(++ids),
      controller.signal,
    )
  const batch = check()
  const a = await batch('one', size)
  await batch('another', size)
  const b = await batch('one', size)
  assert.equal(calls, 2)
  assert.equal(b.piece, b.outfit![0].piece)
  const pieces = [...a.outfit!, ...b.outfit!].map((entry) => entry.piece)
  assert.equal(new Set(pieces.map((p) => p.id)).size, 4)
  b.outfit![0].piece.name = 'Edited'
  assert.equal(a.piece.name, 'Tee')
  await check()('one', size)
  assert.equal(calls, 3)
  controller.abort()
  await assert.rejects(batch('one', size), /cancelled/)
})

test('a failed or uncertain recognition is retried, cancellation cannot populate the cache', async () => {
  const controller = new AbortController()
  let calls = 0
  const check = reuseBatchRecognition(
    async (original) => {
      calls++
      if (calls === 3) controller.abort()
      return {
        ...shot(original, 'x'),
        issue: calls === 1 ? 'service' : calls === 2 ? 'unclear' : undefined,
      }
    },
    () => 'copy',
    controller.signal,
  )
  assert.equal((await check('a', size)).issue, 'service')
  assert.equal((await check('a', size)).issue, 'unclear')
  await assert.rejects(check('a', size), /cancelled/)
  assert.equal(calls, 3)
})
