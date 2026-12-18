import { localDate } from './stylist.ts'

// The planner stores local calendar dates. Move in whole days at local noon
// so a change of UTC offset never adds or removes a day from the selection.
export const dateOf = (value: string) => new Date(value + 'T12:00:00')
const weekday = (date: Date) => (date.getDay() + 6) % 7

export function shiftDay(value: string, days: number) {
  const date = dateOf(value)
  date.setDate(date.getDate() + days)
  return localDate(date)
}

export function shiftMonth(value: string, months: number) {
  const date = dateOf(value)
  const day = date.getDate()
  // Land on the last day first, so Jan 31 never skips over February.
  date.setMonth(date.getMonth() + months + 1, 0)
  date.setDate(Math.min(day, date.getDate()))
  return localDate(date)
}

export function navigateDay(value: string, key: string, shift = false) {
  switch (key) {
    case 'ArrowLeft':
      return shiftDay(value, -1)
    case 'ArrowRight':
      return shiftDay(value, 1)
    case 'ArrowUp':
      return shiftDay(value, -7)
    case 'ArrowDown':
      return shiftDay(value, 7)
    case 'Home':
      return shiftDay(value, -weekday(dateOf(value)))
    case 'End':
      return shiftDay(value, 6 - weekday(dateOf(value)))
    case 'PageUp':
      return shiftMonth(value, shift ? -12 : -1)
    case 'PageDown':
      return shiftMonth(value, shift ? 12 : 1)
  }
}

export function monthGrid(month: string) {
  const date = dateOf(month + '-01')
  const title = date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const offset = weekday(date)
  date.setMonth(date.getMonth() + 1, 0)
  const days = date.getDate()
  const labels = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
  const weeks = Array.from({ length: Math.ceil((days + offset) / 7) }, (_, row) =>
    Array.from({ length: 7 }, (_, column) => {
      const day = row * 7 + column - offset + 1
      if (day < 1 || day > days) return
      date.setDate(day)
      return { day, value: localDate(date), label: labels.format(date) }
    }),
  )
  return { title, weeks }
}
