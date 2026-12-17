import test from 'node:test'
import assert from 'node:assert/strict'
import { belowZero, readTemperature, toggleSign } from '../src/weatherInput.ts'

test('Celsius accepts keyboard input and copied readings on either side of zero', () => {
  for (const [text, expected] of [
    ['-70', -70],
    ['  −5  ', -5],
    ['−4,5 °C', -4.5],
    ['–9.25', -9.25],
    ['-0', 0],
    [',5', 0.5],
    ['+.5', 0.5],
    ['0°C', 0],
    ['12.07', 12.07],
    ['+60,0', 60],
  ] as const)
    assert.equal(readTemperature(text).value, expected, text)
})

test('incomplete entries keep Apply disabled without an error while typing', () => {
  for (const text of ['', ' ', '-', '−', '+', ',', '-.', '12.', '-6,']) {
    const result = readTemperature(text)
    assert.equal(result.value, undefined, text)
    assert.equal(result.partial, true, text)
    assert.ok(result.error)
  }
})

test('rejects invalid pasted numbers and explains precision and range', () => {
  for (const text of ['61', '60,01', '−70.1', '120', '-1000'])
    assert.match(readTemperature(text).error!, /−70 and 60/, text)
  for (const text of ['5,001', '1.999']) assert.match(readTemperature(text).error!, /decimal/, text)
  for (const text of ['--4', '+-4', '23°F', '20,1.3', '5 degrees', '0x10', '1e1', '1 2', 'NaN']) {
    const result = readTemperature(text)
    assert.equal(result.value, undefined, text)
    assert.ok(result.error, text)
    assert.ok(!result.partial, text)
  }
})

test('a sign button works before typing and preserves incomplete decimals and pasted minus', () => {
  assert.equal(toggleSign(''), '-')
  assert.equal(toggleSign('-'), '')
  assert.equal(toggleSign('−4,5'), '4,5')
  assert.equal(toggleSign('+4,5'), '-4,5')
  for (const text of ['0', '15', '3,', '0.5', '12,30']) {
    const negative = toggleSign(text)
    assert.ok(belowZero(negative))
    assert.equal(toggleSign(negative), text)
    assert.ok(!belowZero(text))
  }
})
