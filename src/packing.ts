import { dateOf, daysFrom, offset } from './planDates.ts'
import { isPersonal, localDate, type Data } from './stylist.ts'

export type Trip = NonNullable<Data['packing']>[number]
export type DateRange = Pick<Trip, 'start' | 'count'>

function validDay(date: string) {
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && localDate(dateOf(date)) === date
}

function validRange(range: DateRange) {
  return Number.isInteger(range?.count) && range.count >= 1 && range.count <= 7 && validDay(range.start)
}

export function includesDay(range: DateRange, date: string) {
  return (
    validRange(range) &&
    validDay(date) &&
    date >= range.start &&
    date <= offset(range.start, range.count - 1)
  )
}

const idList = (value: unknown) =>
  Array.isArray(value) && value.every((id) => typeof id === 'string' && id.length > 0)

export function validTrip(trip: Trip) {
  return (
    validRange(trip) &&
    typeof trip.sample === 'boolean' &&
    idList(trip.checked) &&
    !!trip.days &&
    typeof trip.days === 'object' &&
    !Array.isArray(trip.days) &&
    Object.values(trip.days).every(idList)
  )
}

// Keep the dates of a saved trip even before packing begins. A piece can
// remain in the suitcase while another piece in the same outfit is washed.
export function prunePacking(next: Data, previous: Data): Data {
  if (
    !Array.isArray(next.packing) ||
    !next.packing.length ||
    (next.items === previous.items && next.plan === previous.plan && next.packing === previous.packing)
  )
    return next
  const items = new Map(next.items.map((p) => [p.id, p]))
  function inWardrobe(look: string[] | undefined, sample: boolean): look is string[] {
    return (
      !!look?.length &&
      look.every((id) => {
        const piece = items.get(id)
        return piece && isPersonal(piece) !== sample
      })
    )
  }
  const packing: Trip[] = []
  const seen = new Set<string>()
  for (const trip of next.packing) {
    if (!validTrip(trip)) continue
    const { start, count, sample } = trip
    // The first valid copy is the most recently edited. Combining duplicate
    // copies could undo an explicit reset of the newer list.
    const key = [start, count, sample].join(':')
    if (seen.has(key)) continue
    const days: Trip['days'] = {}
    const clean = new Set<string>()
    for (const date of daysFrom(start, count)) {
      const saved = next.plan[date]?.ids
      // An unsaved preview can fill a never-planned date or replace a sample.
      // Clearing a real plan must never bring back the old preview for that day.
      const preview = saved ? !sample && inWardrobe(saved, true) : !previous.plan[date]
      const look = preview ? trip.days[date] : saved
      if (!inWardrobe(look, sample)) continue
      days[date] = [...new Set(look)]
      for (const id of days[date]) if (!items.get(id)?.laundry) clean.add(id)
    }
    if (!Object.keys(days).length) continue
    seen.add(key)
    const checked = [...new Set(trip.checked.filter((id) => clean.has(id)))]
    packing.push({ start, count, sample, days, checked })
  }
  return { ...next, packing: packing.length ? packing : undefined }
}

// A two-day weekend and a seven-day trip starting on that same Saturday
// have independent packing lists. Only the exact saved range moves to front.
export function rememberTrip(next: Data, range: DateRange, sample: boolean): Data {
  if (!validRange(range) || typeof sample !== 'boolean') return next
  const { start, count } = range
  const matches = (t: Trip) => t.start === start && t.count === count && t.sample === sample
  const trips = Array.isArray(next.packing) ? next.packing.filter(validTrip) : []
  const selected = trips.find(matches) ?? { start, count, sample, days: {}, checked: [] }
  const packing = [selected, ...trips.filter((trip) => !matches(trip))]
  return prunePacking({ ...next, packing }, next)
}
