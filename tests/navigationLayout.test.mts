import assert from 'node:assert/strict'
import test from 'node:test'
import { headerLayout, tabLayout } from '../src/navigationLayout.ts'

test('phones borrow space for longer tab names before wrapping onto another row', () => {
  const small = tabLayout(320, 568, 1)
  assert.equal(small.equal, true)
  assert.equal(small.height, 60)
  const larger = tabLayout(320, 568, 1.3)
  assert.equal(larger.equal, false)
  assert.equal(larger.rows, 1)
  assert.equal(larger.size, small.size)
  assert.equal(larger.icons, true)

  const large = tabLayout(320, 568, 2)
  assert.equal(large.rows, 2)
  assert.equal(large.size, small.size)
  assert.equal(large.icons, false)
  assert.ok(large.height >= 2 * 44)
  assert.equal(tabLayout(320, 568, 3.2).rows, 3)
})

test('landscape gives text priority over icons while preserving space for the page', () => {
  const landscape = tabLayout(568, 320, 2)
  assert.equal(landscape.horizontal, true)
  assert.equal(landscape.size, 13)
  assert.equal(landscape.rows, 1)
  assert.equal(landscape.icons, false)
  assert.equal(tabLayout(844 - 2 * 47, 390, 2).icons, true)
  assert.equal(tabLayout(568, 320, 1).height, 50)
  const largest = tabLayout(568, 320, 3.2)
  assert.ok(largest.size * 3.2 >= landscape.size * 2)
  assert.ok(largest.height <= 60)
})

test('tablet actions stay in the frame when text grows or a notch takes up space', () => {
  for (const guest of [true, false]) {
    assert.equal(headerLayout(940, 880, 1, false, guest).separate, false)
    assert.equal(headerLayout(1024, 924, 1.6, false, guest).separate, true)
    assert.equal(headerLayout(1024, 924 - 2 * 59, 1, false, guest).separate, true)
    assert.equal(headerLayout(1440, 1216, 1.3, false, guest).separate, false)
  }
})

test('small screens keep the add action reachable without covering the home button', () => {
  const room = 320 - 2 * 14
  assert.equal(headerLayout(320, room, 1, true, false).iconOnly, false)
  assert.equal(headerLayout(320, room, 1.6, true, false).iconOnly, true)
  const guest = headerLayout(320, room, 2, true, true)
  assert.ok(guest.wordmarkWidth + 86 + 40 + guest.profile + 2 * guest.gap < room)
})
