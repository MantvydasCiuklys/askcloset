import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanSizes, sizeFor } from '../src/sizes.ts'

test('a find shows the size of its kind of clothing', () => {
  const sizes = { Tops: 'M', Shoes: '38' }
  assert.equal(sizeFor({ sizes }, 'Tops'), 'M')
  assert.equal(sizeFor({ sizes }, 'Dresses'), 'M')
  assert.equal(sizeFor({ sizes }, 'Outerwear'), 'M')
  assert.equal(sizeFor({ sizes }, 'Shoes'), '38')
  assert.equal(sizeFor({ sizes }, 'Bottoms'), undefined)
  assert.equal(sizeFor({ sizes }, 'Bags'), undefined)
  assert.equal(sizeFor({}, 'Tops'), undefined)
})

test('blank sizes are not stored', () => {
  assert.deepEqual(cleanSizes({ Tops: ' M ', Bottoms: '  ' }), { Tops: 'M' })
  assert.equal(cleanSizes({ Tops: '' }), undefined)
})
