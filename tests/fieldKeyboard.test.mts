import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compactKeyboard, fieldKeyboard, fieldOffset } from '../src/fieldKeyboard.ts'

test('prices request decimal input and wear counts request digits, with Return on iOS', () => {
  for (const os of ['android', 'web']) {
    assert.equal(fieldKeyboard(true, os), 'decimal-pad')
    assert.equal(fieldKeyboard('integer', os), 'number-pad')
    assert.equal(fieldKeyboard(false, os), 'default')
  }
  assert.equal(fieldKeyboard('integer', 'ios'), 'numbers-and-punctuation')
  assert.equal(fieldKeyboard(true, 'ios'), 'numbers-and-punctuation')
  assert.equal(fieldKeyboard(false, 'ios'), 'default')
})

test('compact editing handles landscape and Android window resizing without double subtraction', () => {
  const frame = { width: 812, screenY: 159, height: 216 }
  assert.equal(compactKeyboard(812, 375, frame), true)
  assert.equal(compactKeyboard(812, 159, frame), true)
  assert.equal(compactKeyboard(812, 312, { ...frame, screenY: 312 }), false)
  assert.equal(compactKeyboard(390, 844, { width: 390, height: 335, screenY: 509 }), false)
})

test('a floating keypad, a split keyboard, or an external keyboard leave the form intact', () => {
  assert.equal(compactKeyboard(812, 375, { width: 330, height: 216, screenY: 159 }), false)
  assert.equal(compactKeyboard(812, 375, { width: 812, height: 80, screenY: 180 }), false)
  assert.equal(compactKeyboard(812, 375, { width: 812, height: 0, screenY: 90 }), false)
  assert.equal(compactKeyboard(812, 200), false)
})

test('the smallest scroll reveals a field on either side of the visible form', () => {
  assert.equal(fieldOffset(95, 160, 142, 48), 95)
  assert.equal(fieldOffset(95, 160, 70, 48), 50)
  assert.equal(fieldOffset(95, 160, 224, 48), 132)
  assert.equal(fieldOffset(25, 160, 3, 48), 0)
  assert.equal(fieldOffset(25, 72, 98, 48), 86)
})

test('tall notes align with the top and a pending layout cannot move a form', () => {
  assert.equal(fieldOffset(5, 85, 119, 98), 119)
  assert.equal(fieldOffset(119, 85, 119, 98), 119)
  assert.equal(fieldOffset(119, 0, 5, 98), 119)
  assert.equal(fieldOffset(119, 20, 5, 0), 119)
})
