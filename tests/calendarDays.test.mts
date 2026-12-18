import assert from 'node:assert/strict'
import test from 'node:test'
import { dateOf, monthGrid, navigateDay, shiftDay, shiftMonth } from '../src/calendarDays.ts'

test('the calendar has complete Monday to Sunday rows, even in a six-week month', () => {
  const { title, weeks } = monthGrid('2027-05')
  assert.equal(title, 'May 2027')
  assert.equal(weeks.length, 6)
  assert.ok(weeks.every((week) => week.length === 7))
  assert.equal(weeks[0][4], undefined)
  assert.equal(weeks[0][5]?.label, 'Saturday, May 1, 2027')
  assert.equal(weeks[5][0]?.value, '2027-05-31')
  assert.equal(weeks[5][1], undefined)
  const days = weeks.flat().filter(Boolean)
  assert.equal(days.length, 31)
  assert.equal(new Set(days.map((day) => day?.value)).size, 31)
  assert.equal(monthGrid('2027-02').weeks.length, 4)
  assert.equal(monthGrid('2028-02').weeks.flat().filter(Boolean).length, 29)
})

test('day and week arrows cross month, leap day and year boundaries', () => {
  assert.equal(navigateDay('2026-12-31', 'ArrowRight'), '2027-01-01')
  assert.equal(navigateDay('2027-01-01', 'ArrowLeft'), '2026-12-31')
  assert.equal(navigateDay('2028-03-07', 'ArrowUp'), '2028-02-29')
  assert.equal(navigateDay('2026-12-28', 'ArrowDown'), '2027-01-04')
  assert.equal(navigateDay('2027-01-01', 'Home'), '2026-12-28')
  assert.equal(navigateDay('2026-12-31', 'End'), '2027-01-03')
  assert.equal(navigateDay('2026-12-28', 'Home'), '2026-12-28')
  assert.equal(navigateDay('2027-01-03', 'End'), '2027-01-03')
  for (const key of ['Enter', ' ', 'Tab', 'Escape']) {
    assert.equal(navigateDay('2026-12-31', key), undefined)
  }
})

test('month and year navigation clamp to the last available day', () => {
  assert.equal(shiftMonth('2026-12-31', 1), '2027-01-31')
  assert.equal(shiftMonth('2027-01-01', -1), '2026-12-01')
  assert.equal(navigateDay('2027-03-31', 'PageUp'), '2027-02-28')
  assert.equal(navigateDay('2028-01-31', 'PageDown'), '2028-02-29')
  assert.equal(navigateDay('2028-02-29', 'PageUp', true), '2027-02-28')
  assert.equal(navigateDay('2028-02-29', 'PageDown', true), '2029-02-28')
})

test('local dates stay consecutive through the spring and autumn clock changes', () => {
  for (const [sunday, monday] of [
    ['2027-03-28', '2027-03-29'],
    ['2027-10-31', '2027-11-01'],
    ['2027-03-14', '2027-03-15'],
    ['2027-11-07', '2027-11-08'],
  ]) {
    assert.equal(dateOf(sunday).getHours(), 12)
    assert.equal(shiftDay(sunday, 1), monday)
    assert.equal(shiftDay(monday, -1), sunday)
  }
})
