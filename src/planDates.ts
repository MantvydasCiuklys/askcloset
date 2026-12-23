import { dateOf, shiftDay as offset } from './calendarDays.ts'
import { keyFor, type Data, type Look } from './stylist.ts'

// Calendar days never need a UTC conversion. Noon is stable across local DST.
export { dateOf, offset }
export const format = (date: string, format: Intl.DateTimeFormatOptions) =>
  dateOf(date).toLocaleDateString('en-US', format)
export const longDate = (date: string) =>
  format(date, { weekday: 'long', month: 'long', day: 'numeric' })
export const shortDate = (date: string) => format(date, { month: 'short', day: 'numeric' })
export const weekday = (date: string) => format(date, { weekday: 'short' })
export const dayLabel = (date: string) => weekday(date) + ', ' + shortDate(date)
// Two weeks cover most holidays, and reach as far as the forecast.
export const longestTrip = 14
export const daysFrom = (start: string, count: number) =>
  Array.from({ length: count }, (_, i) => offset(start, i))

// Every day from today on that has an outfit or a note, soonest first.
export function upcoming({ plan, notes }: Pick<Data, 'plan' | 'notes'>, today: string) {
  return [...new Set([...Object.keys(plan), ...Object.keys(notes ?? {})])]
    .filter((date) => date >= today)
    .sort()
    .map((date) => ({ date, look: plan[date] as Look | undefined, note: notes?.[date] }))
}

// The first planned day of each piece, to see what has to be clean in time.
export function neededFor(data: Pick<Data, 'plan' | 'notes'>, today: string) {
  const days = new Map<string, string>()
  for (const { date, look } of upcoming(data, today))
    for (const id of look?.ids ?? []) if (!days.has(id)) days.set(id, date)
  return days
}

// An explicit target from Planner always wins. Scheduling the same outfit again
// should offer the next open day, even if the original plan was in the past.
export function initialPlanDate(plan: Data['plan'], look: Look, today: string, another?: string) {
  if (!another && (!plan[today] || keyFor(plan[today]) !== keyFor(look))) return today
  let date = another && another < today ? today : offset(another ?? today, 1)
  while (plan[date]) date = offset(date, 1)
  return date
}

export function targetStatus(plan: Data['plan'], look: Look, date: string, month: string) {
  if (!date.startsWith(month + '-')) return 'choose'
  const previous = plan[date]
  if (!previous) return 'open'
  return keyFor(previous) === keyFor(look) ? 'same' : 'replace'
}

// Swapping a locked piece transfers that lock to the replacement. Discard locks
// belonging to a different outfit when a swap began in Saved or wear history.
export function swapLocks(
  look: Look,
  oldId: string,
  newId: string,
  pin: string | undefined,
  kept: string[],
) {
  const update = (id: string) => (id === oldId ? newId : id)
  const fixed = pin && look.ids.includes(pin) ? update(pin) : undefined
  const locks = kept
    .filter((id) => look.ids.includes(id))
    .map(update)
    .filter((id) => id !== fixed)
  return { fixed, kept: [...new Set(locks)] }
}
