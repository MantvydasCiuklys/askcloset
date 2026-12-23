import { bundledTop as bundled } from './outfitBase.ts'
import { outfitSignature, weatherFit } from './dailyRanking.ts'
import { dateOf, longestTrip } from './planDates.ts'
import {
  isPersonal,
  recommend,
  closetItems,
  stylingItems,
  wardrobeHint,
  type Category,
  type Data,
  type Look,
  type Occasion,
  type Piece,
  type Style,
  type Weather,
} from './stylist.ts'

// What a day usually calls for, until the shopper says otherwise.
export const defaultOccasion = (date: string): Occasion =>
  [0, 6].includes(dateOf(date).getDay()) ? 'Weekend' : 'Work'
export type WeekRequest = { date: string; occasion: Occasion; weather?: Weather }
export type WeekDay = Required<WeekRequest> & {
  existing: boolean
  look?: Look
  pieces: Piece[]
  alternatives: Look[]
  hint?: string
  // Keep the full rotation. A look ruled out by a neighboring day may
  // become a good alternative again after the user changes that day.
  rotation: Look[]
}
export type WeekPlan = {
  days: WeekDay[]
  packed: Piece[]
  sample: boolean
  reuse: boolean
  style: Style
  hint?: string
}

type Choice = {
  look: Look
  pieces: Piece[]
  upper?: string
  core: string
  date: number
}
type Slot = { day: WeekDay; choices: Choice[]; selected?: Choice; restored?: boolean }

// Use a calendar day number so adjacency works across DST and month boundaries.
const dayNumber = (date: string) => Date.parse(date + 'T00:00:00Z') / 86400000
const noPins = new Set<string>()
const upper = (p: Piece) => p.category === 'Tops' || p.category === 'Dresses' || bundled(p)

function resolve(look: Look, date: number, clean: Map<string, Piece>): Choice | undefined {
  const pieces = look.ids.flatMap((id) => clean.get(id) ?? [])
  if (!pieces.length || pieces.length !== look.ids.length) return
  return {
    look,
    date,
    pieces,
    upper: pieces.find(upper)?.id,
    core: outfitSignature(pieces, noPins),
  }
}

function repeats(choice: Choice, others: Choice[], neighbors: Choice[]) {
  let cost = 0
  for (const other of [...others, ...neighbors]) {
    const adjacent = Math.abs(other.date - choice.date) === 1
    if (!adjacent && neighbors.includes(other)) continue
    if (choice.core === other.core) cost += 100
    if (choice.upper && other.upper === choice.upper && adjacent) cost += 80
  }
  return cost
}

function cost(choice: Choice, others: Choice[], reuse: boolean) {
  let score = 0
  for (const piece of choice.pieces) {
    const count = others.reduce((n, other) => n + Number(other.look.ids.includes(piece.id)), 0)
    if (reuse) {
      // Reuse shoes and layers freely, but avoid relying on a single
      // pair of trousers or one dress for an entire week.
      if (!count) score += 3
      if (count >= 3 && (upper(piece) || piece.category === 'Bottoms')) score += count - 2
    } else {
      score += count * (upper(piece) ? 3 : piece.category === 'Bottoms' ? 1.4 : 0.6)
    }
  }
  return score
}

// Keep several partial weeks alive. A greedy first day can otherwise use up
// the only good match for a later occasion or a change in the forecast.
function choose(slots: Slot[], neighbors: Choice[], reuse: boolean) {
  const fixed = slots.flatMap((slot) => slot.selected ?? [])
  const open = slots.filter((s) => !s.selected && s.choices.length)
  let beam = [{ picks: fixed, score: 0 }]
  for (const slot of open) {
    // Two equally varied weeks can put the strongest daily pick on opposite
    // ends of the trip. Favor it on the first open day when the clothes fit.
    const rankWeight = slot === open[0] ? 1 : 0.65
    const seen = new Set<string>()
    beam = beam
      .flatMap(({ picks, score }) =>
        slot.choices.map((choice, rank) => ({
          picks: [...picks, choice],
          score:
            score + repeats(choice, picks, neighbors) + cost(choice, picks, reuse) + rank * rankWeight,
        })),
      )
      .sort((a, b) => a.score - b.score)
      // Changing only the order of earlier days cannot improve a later
      // pick if the same clothes were worn and the most recent top is equal.
      .filter(({ picks }) => {
        if (seen.size >= 40) return false
        const history = picks
          .map((c) => c.core)
          .sort()
          .join('/')
        const key = history + ':' + picks[picks.length - 1].upper
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
  }
  open.forEach((slot, i) => (slot.selected = beam[0].picks[fixed.length + i]))
}

const profile = (occasion: Occasion, weather: Weather) =>
  [occasion, weather.temp, weather.condition].join('|')

// The daily ranker intentionally offers different pieces on every card.
// For travel, also ask it to remix the strongest shared pieces. Keep the
// best complete daily look in the pool for each forecast and occasion.
function remix(slots: Slot[], data: Data, style: Style, clean: Map<string, Piece>) {
  const usage = new Map<Piece, number>()
  for (const { choices, selected } of slots) {
    const options = selected ? [selected] : choices
    options.forEach((choice, rank) => {
      for (const piece of choice.pieces) {
        usage.set(piece, (usage.get(piece) ?? 0) + (selected ? 5 : 1 / (rank + 1)))
      }
    })
  }
  const capacity: Record<Category, number> = {
    Tops: 3,
    Bottoms: 2,
    Shoes: 2,
    Dresses: 1,
    Outerwear: 1,
    Bags: 1,
    Accessories: 1,
  }
  const shared = [...usage.keys()]
    .sort((a, b) => usage.get(b)! - usage.get(a)!)
    .filter((p) => capacity[p.category]-- > 0)
  if (shared.length === usage.size) return
  const mixes = new Map<string, Look[]>()
  const skipped = new Set(
    Object.entries(data.ratings).flatMap(([key, rating]) => {
      if (rating >= 0) return []
      const pieces = key.split('|').flatMap((id) => clean.get(id) ?? [])
      return outfitSignature(pieces, noPins)
    }),
  )
  for (const slot of slots) {
    if (slot.selected || !slot.choices.length) continue
    const { date, occasion, weather } = slot.day
    const key = profile(occasion, weather)
    if (!mixes.has(key)) {
      const items = [...new Set([...shared, ...slot.choices[0].pieces])]
      mixes.set(key, recommend({ ...data, items, occasion, weather }, style, undefined, 0, date))
    }
    // A smaller travel wardrobe might fall back to sandals or omit the
    // only coat. Keep the full wardrobe's level of weather protection.
    const fit = (choice: Choice) =>
      choice.pieces.reduce((sum, p) => sum + weatherFit(p, weather, occasion), 0)
    const minimum = fit(slot.choices[0])
    const extra = mixes.get(key)!.flatMap((look) => {
      const c = resolve(look, dayNumber(date), clean)
      if (!c || skipped.has(c.core) || slot.choices.some((o) => o.core === c.core)) return []
      return fit(c) >= minimum ? c : []
    })
    slot.choices.splice(1, 0, ...extra)
  }
}

export function planWeek(
  data: Data,
  requests: readonly WeekRequest[],
  options: { reuse?: boolean; style?: Style } = {},
): WeekPlan {
  return schedule(data, requests, options.reuse ?? false, options.style ?? data.preference)
}

export function refreshDay(data: Data, plan: WeekPlan, date: string, occasion?: Occasion): WeekPlan {
  const day = plan.days.find((d) => d.date === date)
  if (!day || day.existing) return plan
  const requests = plan.days.map((d) => (d === day && occasion ? { ...d, occasion } : d))
  return schedule(data, requests, plan.reuse, plan.style, plan, date)
}

function schedule(
  data: Data,
  requests: readonly WeekRequest[],
  reuse: boolean,
  style: Style,
  previous?: WeekPlan,
  refresh?: string,
): WeekPlan {
  // An outfit that is already planned can include pieces that were put away since.
  const closet = closetItems(data.items)
  const wardrobe = stylingItems(data.items)
  const sample = wardrobe.length > 0 && !isPersonal(wardrobe[0])
  const plan: WeekPlan = { days: [], packed: [], reuse, style, sample }
  const dates = new Set(requests.map((r) => r.date))
  if (
    !dates.size ||
    dates.size > longestTrip ||
    dates.size !== requests.length ||
    [...dates].some(
      (d) =>
        !Number.isInteger(dayNumber(d)) ||
        new Date(dayNumber(d) * 86400000).toISOString().slice(0, 10) !== d,
    )
  ) {
    return { ...plan, hint: 'Choose between one and 14 different dates.' }
  }

  const clean = new Map(closet.filter((p) => !p.laundry).map((p) => [p.id, p]))
  const missing = !wardrobe.length
    ? 'Add a dress or a top and bottoms, plus shoes, to plan your week.'
    : !clean.size
      ? 'Everything is in the laundry. Mark pieces clean to plan outfits.'
      : wardrobeHint(
          sample ? wardrobe.map((p) => (bundled(p) ? { ...p, category: 'Tops' } : p)) : wardrobe,
        )
  const pools = new Map<string, Look[]>()
  const ordered = [...requests].sort((a, b) => dayNumber(a.date) - dayNumber(b.date))
  const slots: Slot[] = ordered.map(({ date, occasion, weather = data.weather }) => {
    const existing = data.plan[date]
    const day: WeekDay = {
      date,
      occasion: existing?.occasion ?? occasion,
      weather,
      existing: !!existing,
      pieces: [],
      alternatives: [],
      rotation: [],
    }
    const number = dayNumber(date)
    if (existing) {
      const selected = resolve(existing, number, clean)
      if (!selected) {
        day.hint = existing.ids.some((id) => closet.some((p) => p.id === id && p.laundry))
          ? 'A piece in this plan is in the laundry.'
          : 'This plan uses pieces outside your current wardrobe.'
      }
      return { day, choices: [], selected }
    }
    if (missing) return { day: { ...day, hint: missing }, choices: [] }

    const prior = previous?.days.find((d) => d.date === date && d.occasion === occasion)
    const selected = prior?.look && resolve(prior.look, number, clean)
    const poolKey = profile(occasion, weather)
    let looks = selected && prior?.rotation.length ? prior.rotation : pools.get(poolKey)
    if (!looks) {
      const context = { ...data, occasion, weather }
      looks = recommend(context, style, undefined, 0, date)
      // One shared deck per occasion and forecast. A second page gives a
      // full week enough different outfits without re-ranking each day, and
      // a longer trip needs a few more.
      const alike = ordered.filter(
        (r) => profile(r.occasion, r.weather ?? data.weather) === poolKey,
      ).length
      const pages = alike > 7 ? 4 : alike > 1 ? 2 : 1
      for (let page = 1; page < pages && looks.length === page * 5; page++) {
        looks = looks.concat(recommend(context, style, undefined, page, date))
      }
      pools.set(poolKey, looks)
    }
    const distinct = new Map<string, Choice>()
    for (const look of looks) {
      const choice = resolve(look, number, clean)
      if (choice && !distinct.has(choice.core)) distinct.set(choice.core, choice)
    }
    const choices = [...distinct.values()]
    if (!choices.length) day.hint = 'Try a different occasion or add more pieces.'
    return { day, choices, selected, restored: !!selected }
  })

  const neighbors: Choice[] = []
  for (const [date, look] of Object.entries(data.plan)) {
    const number = dayNumber(date)
    if (dates.has(date) || !ordered.some((d) => Math.abs(dayNumber(d.date) - number) === 1)) continue
    const choice = resolve(look, number, clean)
    if (choice) neighbors.push(choice)
  }
  const compact = reuse && slots.length > 1
  if (compact) remix(slots, data, style, clean)
  choose(slots, neighbors, compact)

  const others = (slot: Slot) => slots.flatMap((s) => (s !== slot ? (s.selected ?? []) : []))
  const target = slots.find((s) => s.day.date === refresh && s.restored)
  if (target?.selected) {
    const selected = target.selected
    const rest = others(target)
    const limit = repeats(selected, rest, neighbors)
    target.selected =
      target.choices.find((c) => c.core !== selected.core && repeats(c, rest, neighbors) <= limit) ??
      selected
  }

  const packed = new Map<string, Piece>()
  for (const slot of slots) {
    const { day, choices, selected } = slot
    if (!selected || day.existing) continue
    const rest = others(slot)
    const limit = repeats(selected, rest, neighbors)
    // Keep the alternatives compatible with the rest of the week. Move
    // the last pick to the back so repeated taps cycle through the options.
    const options = choices.filter((c) => c.core !== selected.core)
    if (!slot.restored) {
      options.sort((a, b) => cost(a, rest, compact) - cost(b, rest, compact))
    }
    day.rotation = [...options, selected].map((c) => c.look)
    day.alternatives = options.filter((c) => repeats(c, rest, neighbors) <= limit).map((c) => c.look)
    if (limit) {
      plan.hint = 'Some pieces repeat. Add another top or dress for more variety.'
    }
  }
  for (const { day, selected } of slots) {
    if (selected) {
      day.look = selected.look
      day.pieces = selected.pieces
      for (const p of day.pieces) packed.set(p.id, p)
    }
    plan.days.push(day)
  }
  plan.packed = [...packed.values()]
  if (!plan.packed.length) plan.hint = missing ?? plan.days.find((day) => day.hint)?.hint
  return plan
}
