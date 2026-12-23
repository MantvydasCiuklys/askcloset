import { keyFor, type Data, type Look } from './stylist.ts'
import { wearKey } from './wear.ts'

// Combine the edits of two devices that started from the same wardrobe. Edits to
// different pieces, outfits and days all stay. Undefined means that both changed
// the same thing and only the owner can choose.
class Conflict extends Error {}

type Values = Record<string, unknown>

// JSON leaves out undefined fields and the server may reorder keys.
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const [left, right] = [a as Values, b as Values]
  return [...new Set([...Object.keys(left), ...Object.keys(right)])].every((key) =>
    same(left[key], right[key]),
  )
}

type Resolve = (base: unknown, mine: unknown, theirs: unknown) => unknown
const conflict: Resolve = () => {
  throw new Conflict()
}
// Small choices such as today's occasion follow the device in use.
const latest: Resolve = (_, mine) => mine

function pick(base: unknown, mine: unknown, theirs: unknown, resolve: Resolve) {
  if (same(mine, theirs) || same(mine, base)) return theirs
  return same(theirs, base) ? mine : resolve(base, mine, theirs)
}

const isRecord = (value: unknown): value is Values =>
  !!value && typeof value === 'object' && !Array.isArray(value)

function mergeRecords(base: Values, mine: Values, theirs: Values, resolve: Resolve) {
  const result: Values = {}
  for (const key of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
    const value = pick(base[key], mine[key], theirs[key], resolve)
    if (value !== undefined) result[key] = value
  }
  return result
}

// Two edits to one piece combine when they touch different details, such as its
// price on one device and its laundry status on the other.
const byField: Resolve = (base, mine, theirs) => {
  if (!isRecord(base) || !isRecord(mine) || !isRecord(theirs)) throw new Conflict()
  return mergeRecords(base, mine, theirs, conflict)
}

function mergeLists<T>(
  base: T[],
  mine: T[],
  theirs: T[],
  keyOf: (value: T) => string,
  resolve: Resolve = byField,
) {
  const index = (list: T[]) => {
    const map = new Map(list.map((value) => [keyOf(value), value]))
    // Without unique keys there is no telling which entry changed.
    if (map.size !== list.length) throw new Conflict()
    return map
  }
  const [before, left, right] = [base, mine, theirs].map(index)
  const known = (value: T) => before.has(keyOf(value)) || right.has(keyOf(value))
  const kept = theirs.flatMap((value) => {
    const key = keyOf(value)
    const merged = pick(before.get(key), left.get(key), value, resolve)
    return merged === undefined ? [] : [merged as T]
  })
  // An entry the other device deleted can still hold an edit made here.
  for (const [key, value] of left)
    if (before.has(key) && !right.has(key)) pick(before.get(key), value, undefined, conflict)
  const first = mine.findIndex(known)
  const added = mine.flatMap((value, at) =>
    known(value) ? [] : [{ value, front: first < 0 || at < first }],
  )
  return [
    ...added.filter((entry) => entry.front).map((entry) => entry.value),
    ...kept,
    ...added.filter((entry) => !entry.front).map((entry) => entry.value),
  ]
}

function merge(base: Data, mine: Data, theirs: Data): Data {
  const { items, saved, plan, notes, ratings, worn, shopping, ...settings } = theirs
  const {
    items: baseItems,
    saved: baseSaved,
    plan: basePlan,
    notes: baseNotes,
    ratings: baseRatings,
    worn: baseWorn,
    shopping: baseShopping,
    ...baseSettings
  } = base
  const {
    items: myItems,
    saved: mySaved,
    plan: myPlan,
    notes: myNotes,
    ratings: myRatings,
    worn: myWorn,
    shopping: myShopping,
    ...mySettings
  } = mine
  const result = {
    ...mergeRecords(baseSettings, mySettings, settings, latest),
    items: mergeLists(baseItems, myItems, items, (piece) => piece.id),
    saved: mergeLists(baseSaved, mySaved, saved, keyFor),
    plan: mergeRecords(basePlan, myPlan, plan, conflict),
    ratings: mergeRecords(baseRatings, myRatings, ratings, latest),
    ...((notes || myNotes) && {
      notes: mergeRecords(baseNotes ?? {}, myNotes ?? {}, notes ?? {}, conflict),
    }),
    ...((worn || myWorn) && { worn: mergeLists(baseWorn ?? [], myWorn ?? [], worn ?? [], wearKey) }),
    ...((shopping || myShopping) && {
      shopping: mergeLists(baseShopping ?? [], myShopping ?? [], shopping ?? [], (e) => e.piece.id),
    }),
  } as Data
  // One device may have used a piece that the other removed.
  const pieces = new Set(result.items.map((piece) => piece.id))
  const removed = new Set([...baseItems, ...myItems, ...items].map((piece) => piece.id))
  for (const id of pieces) removed.delete(id)
  const looks: Pick<Look, 'ids'>[] = [...result.saved, ...Object.values(result.plan)]
  if (removed.size && looks.some((look) => look.ids.some((id) => removed.has(id)))) throw new Conflict()
  return result
}

export function mergeWardrobes(base: Data, mine: Data, theirs: Data): Data | undefined {
  try {
    return merge(base, mine, theirs)
  } catch (error) {
    if (error instanceof Conflict) return
    throw error
  }
}
