import { dateOf, daysFrom, longestTrip, offset } from './planDates.ts'
import { warmCoat } from './dailyRanking.ts'
import { openShoes } from './footwear.ts'
import { conditions, isPersonal, localDate, type Data, type Piece, type Weather } from './stylist.ts'

export type Trip = NonNullable<Data['packing']>[number]
export type Extra = NonNullable<Trip['extras']>[number]
export type DateRange = Pick<Trip, 'start' | 'count'>

export function validDay(date: string) {
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && localDate(dateOf(date)) === date
}

function validRange(range: DateRange) {
  return (
    Number.isInteger(range?.count) &&
    range.count >= 1 &&
    range.count <= longestTrip &&
    validDay(range.start)
  )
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

const extraList = (value: unknown) =>
  value === undefined ||
  (Array.isArray(value) &&
    value.every((e) => typeof e?.name === 'string' && !!e.name && typeof e.packed === 'boolean'))

// The clothes and the weather already say what kind of trip it is, so the ideas follow them.
export function extraIdeas(pieces: Piece[], weather: Weather[] = []) {
  const some = (test: (p: Piece) => boolean) => pieces.some(test)
  const cold = some(warmCoat) || weather.some((w) => w.temp <= 3)
  const bare = some((p) => p.category === 'Dresses' || /skirt/i.test(p.name))
  const hot = weather.some((w) => w.temp >= 27)
  const summer = hot || some((p) => /\bshorts\b/i.test(p.name) || openShoes.test(p.name))
  return [
    cold && 'Gloves',
    cold && bare && 'Warm tights',
    summer && !cold && 'Swimwear',
    summer && !cold && 'Sunscreen',
    (weather.some((w) => w.condition === 'Rainy') ||
      some((p) => /\brain ?(coat|jacket|boots)\b/i.test(p.name))) &&
      'Umbrella',
    'Underwear',
    'Toiletries',
    'Charger',
    'Passport',
  ].filter((idea) => typeof idea === 'string')
}

// Several things can be typed at once. A repeated one is kept as it is.
export function addExtras(extras: Extra[], text: string): Extra[] {
  const next = [...extras]
  for (const part of text.split(/[,;\n]/)) {
    const typed = part.trim().replace(/\s+/g, ' ').slice(0, 60)
    const name = typed.charAt(0).toUpperCase() + typed.slice(1)
    if (!name || next.length >= 40) continue
    if (next.some((e) => e.name.toLowerCase() === name.toLowerCase())) continue
    next.push({ name, packed: false })
  }
  return next
}

// A list that reads well in a message or a note, ticked where it is packed.
export function packingText(title: string, clothes: Extra[], extras: Extra[]) {
  const lines = (things: Extra[]) => things.map((t) => (t.packed ? '✓ ' : '○ ') + t.name)
  return [
    'Packing list · ' + title,
    ...lines(clothes),
    ...(extras.length ? ['', 'Other things', ...lines(extras)] : []),
  ].join('\n')
}

const validExpected = (value: Trip['expected']) =>
  value === undefined || (Number.isFinite(value?.temp) && conditions.includes(value.condition))

export function validTrip(trip: Trip) {
  return (
    validRange(trip) &&
    typeof trip.sample === 'boolean' &&
    idList(trip.checked) &&
    extraList(trip.extras) &&
    validExpected(trip.expected) &&
    !!trip.days &&
    typeof trip.days === 'object' &&
    !Array.isArray(trip.days) &&
    Object.values(trip.days).every(idList)
  )
}

// The weather chosen for a trip also counts when one of its days is picked again.
export function tripWeather({ packing, items }: Pick<Data, 'packing' | 'items'>, date: string) {
  if (!Array.isArray(packing)) return
  const sample = !items.some(isPersonal)
  return packing.find((t) => t.expected && t.sample === sample && validTrip(t) && includesDay(t, date))
    ?.expected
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
    const { start, count, sample, extras, expected } = trip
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
    packing.push({
      start,
      count,
      sample,
      days,
      checked,
      ...(extras?.length && { extras }),
      ...(expected && { expected }),
    })
  }
  return { ...next, packing: packing.length ? packing : undefined }
}

// A two-day weekend and a seven-day trip starting on that same Saturday
// have independent packing lists. Only the exact saved range moves to front.
export function rememberTrip(
  next: Data,
  range: DateRange & Pick<Trip, 'expected'>,
  sample: boolean,
): Data {
  if (!validRange(range) || typeof sample !== 'boolean') return next
  const { start, count, expected } = range
  const matches = (t: Trip) => t.start === start && t.count === count && t.sample === sample
  const trips = Array.isArray(next.packing) ? next.packing.filter(validTrip) : []
  const { expected: _, ...known } = trips.find(matches) ?? {
    start,
    count,
    sample,
    days: {},
    checked: [],
  }
  const selected: Trip = { ...known, ...(expected && { expected }) }
  const packing = [selected, ...trips.filter((trip) => !matches(trip))]
  return prunePacking({ ...next, packing }, next)
}
