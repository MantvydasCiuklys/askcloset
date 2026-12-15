import test from 'node:test'
import assert from 'node:assert/strict'
import { adjustCrop, cropPixels, fitPhoto, fullPhoto, scaleCrop } from '../src/cropGeometry.ts'

const screenshot = { width: 540, height: 1200 }
const frame = fitPhoto(screenshot, { width: 340, height: 300 })

test('a portrait screenshot uses its contained image rectangle, not the letterboxing', () => {
  assert.deepEqual(frame, { width: 135, height: 300 })
  const first = adjustCrop(fullPhoto, 'nw', 15, 60, frame)
  const cut = adjustCrop(first, 'se', -10, -85, frame)
  const pixels = { originX: 60, originY: 240, width: 440, height: 620 }
  assert.deepEqual(cropPixels(cut, screenshot), pixels)
  // A larger viewport or a reopened editor still addresses the original.
  const large = fitPhoto(screenshot, { width: 720, height: 600 })
  assert.deepEqual(cropPixels(adjustCrop(cut, 'move', 0, 0, large), screenshot), pixels)
})

test('dragging a crop against the edge moves it without changing its size', () => {
  const centered = scaleCrop(fullPhoto, true, frame)
  const corner = adjustCrop(centered, 'move', 200, -500, frame)
  assert.deepEqual(cropPixels(corner, screenshot), { originX: 54, originY: 0, width: 486, height: 1080 })
  assert.deepEqual(cropPixels(scaleCrop(centered, false, frame), screenshot), {
    originX: 0,
    originY: 0,
    ...screenshot,
  })
})

test('a handle cannot cross the opposite corner or escape the original', () => {
  for (const grip of ['nw', 'ne', 'se', 'sw'] as const) {
    const dx = grip.endsWith('w') ? 999 : -999
    const dy = grip.startsWith('n') ? 999 : -999
    const small = adjustCrop(fullPhoto, grip, dx, dy, frame)
    const crop = cropPixels(small, screenshot)
    assert.equal(crop.width, 216)
    assert.equal(crop.height, 216)
    assert.deepEqual(adjustCrop(small, grip, -dx, -dy, frame), fullPhoto)
  }
  assert.deepEqual(cropPixels({ left: 0.99999, top: 0.99999, right: 1, bottom: 1 }, screenshot), {
    originX: 539,
    originY: 1199,
    width: 1,
    height: 1,
  })
})
