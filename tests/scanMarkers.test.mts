import assert from 'node:assert/strict'
import { test } from 'node:test'
import { markerSize, scanMarkers } from '../src/scanMarkers.ts'
import { fullPhoto } from '../src/cropGeometry.ts'

test('scan pins track a portrait photo when the displayed width changes', () => {
  const image = { width: 500, height: 1000 }
  const sizes = [
    { width: 272, height: 192 },
    { width: 432, height: 192 },
  ]
  const box = { left: 0.35, right: 0.65, top: 0.1, bottom: 0.4 }
  const [small, large] = sizes.map((size) => scanMarkers(image, size, [box])[0])
  assert.ok(small.x > 88 + 96 * box.left && small.x < 88 + 96 * box.right)
  assert.ok(small.y > 192 * box.top && small.y < 192 * box.bottom)
  assert.equal(large.x - small.x, 80)
  assert.equal(large.y, small.y)
})

test('coincident layers and edge crops keep separate touch targets', () => {
  const area = { width: 272, height: 142 }
  const edge = { ...fullPhoto, right: 0.04, bottom: 0.07 }
  const points = scanMarkers({ width: 900, height: 600 }, area, [
    fullPhoto,
    undefined,
    fullPhoto,
    edge,
    edge,
    edge,
  ])
  for (const [index, p] of points.entries()) {
    assert.ok(p.x >= markerSize / 2 && p.x <= area.width - markerSize / 2)
    assert.ok(p.y >= markerSize / 2 && p.y <= area.height - markerSize / 2)
    for (const q of points.slice(0, index))
      assert.ok(Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y)) >= markerSize)
  }
})
