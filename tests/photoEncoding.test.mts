import assert from 'node:assert/strict'
import test from 'node:test'
import { photoDimensions } from '../src/photoEncoding.ts'

test('decode dimensions preserve aspect ratio, avoid upscaling and never round to zero', () => {
  assert.deepEqual(photoDimensions({ width: 4032, height: 3024 }, 1200), { width: 1200, height: 900 })
  assert.deepEqual(photoDimensions({ width: 3024, height: 4032 }, 1800), { width: 1350, height: 1800 })
  assert.deepEqual(photoDimensions({ width: 271, height: 333 }, 1200), { width: 271, height: 333 })
  assert.deepEqual(photoDimensions({ width: 5702, height: 1 }, 1200), { width: 1200, height: 1 })
  assert.throws(() => photoDimensions({ width: 0, height: 42 }, 1200))
  assert.throws(() => photoDimensions({ width: 42, height: NaN }, 1200))
})
