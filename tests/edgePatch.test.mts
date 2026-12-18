import { test } from 'node:test'
import assert from 'node:assert/strict'
import { eraseEdge } from '../src/edgePatch.ts'

const width = 160
const height = 180
const at = (x: number, y: number) => y * width + x

function fixture() {
  const alpha = new Uint8Array(width * height)
  const rgba = new Uint8ClampedArray(4 * width * height)
  function rect(x: number, y: number, w: number, h: number, color: number[], opacity = 255) {
    for (let row = y; row < y + h; row++)
      for (let col = x; col < x + w; col++) {
        const i = at(col, row)
        alpha[i] = opacity
        rgba.set([...color, opacity], 4 * i)
      }
  }
  rect(20, 42, 120, 124, [17, 44, 73])
  return { alpha, rgba, width, height, rect }
}

test('a tapped patch and detached hook disappear without crossing a thin tag string', () => {
  const image = fixture()
  const wood = [215, 165, 90]
  image.rect(65, 32, 30, 10, wood)
  image.rect(80, 22, 2, 10, [88, 85, 89])
  image.rect(80, 42, 1, 12, wood)
  image.rect(75, 54, 11, 13, wood, 224)
  const before = image.alpha.slice()
  const next = eraseEdge(image, 80.3, 37.6)
  assert.ok(next)
  assert.equal(next[at(80, 37)], 0)
  assert.equal(next[at(81, 23)], 0)
  assert.deepEqual(next.slice(at(0, 45)), before.slice(at(0, 45)))
  assert.deepEqual(image.alpha, before)
})

test('erasing an exposed patch respects the existing mask and never wraps between rows', () => {
  const image = fixture()
  const purple = [162, 57, 202]
  image.rect(140, 98, 20, 9, purple)
  image.rect(0, 99, 5, 6, purple)
  image.rect(130, 103, 4, 4, [17, 44, 73], 0)
  const next = eraseEdge(image, 148, 102)
  assert.ok(next)
  assert.equal(next[at(159, 103)], 0)
  assert.equal(next[at(0, 103)], 255)
  assert.equal(next[at(130, 103)], 0)
  assert.equal(next[at(139, 103)], 255)
})

test('a gradual highlight on the patch is removed all the way to the fabric edge', () => {
  const image = fixture()
  image.rect(65, 32, 30, 10, [216, 156, 96])
  const highlight = [
    [252, 242, 223],
    [252, 236, 210],
    [250, 220, 185],
    [246, 206, 164],
    [238, 190, 144],
    [227, 172, 120],
  ]
  highlight.forEach((rgb, offset) => image.rect(65 + offset, 32, 1, 10, rgb))
  const next = eraseEdge(image, 80, 37)
  assert.ok(next)
  assert.equal(next[at(65, 40)], 0)
  assert.equal(next[at(65, 42)], 255)
})

test('interior details, similar fabric, transparent and out-of-bounds taps are no-ops', () => {
  const image = fixture()
  image.rect(70, 90, 10, 12, [230, 230, 230])
  image.rect(60, 38, 15, 4, [19, 40, 78])
  image.rect(85, 42, 20, 10, [218, 198, 142])
  for (const [x, y] of [
    [75, 95],
    [62, 39],
    [95, 47],
    [100, 90],
    [1, 1],
    [-1, 43],
    [width, 0],
    [0, height],
  ])
    assert.equal(eraseEdge(image, x, y), undefined)
})

test('a large patch and a long narrow strap are refused even with high contrast', () => {
  const image = fixture()
  image.rect(60, 24, 40, 18, [202, 145, 89])
  image.rect(30, 166, 100, 4, [201, 243, 243])
  assert.equal(eraseEdge(image, 80, 32), undefined)
  assert.equal(eraseEdge(image, 70, 167), undefined)
})
