import { ownedBasicKeys, pieceKey } from './basics.ts'
import { euro } from './journal.ts'
import { isPersonal, type Data } from './stylist.ts'

export type TabField =
  'name' | 'preference' | 'sizes' | 'budgetCents' | 'occasion' | 'weather' | 'wardrobe'
export type TabReview = {
  mine: TabField[]
  theirs: TabField[]
  conflicts: TabField[]
  canCombine: boolean
  canKeepMine: boolean
  mineValues: Partial<Record<TabField, string>>
  theirsValues: Partial<Record<TabField, string>>
  mineCount: number
  theirsCount: number
  mineAdded: number
  theirsAdded: number
  combinedCount?: number
}

function fields({ name, preference, sizes, budgetCents, occasion, weather, ...wardrobe }: Data) {
  return { name, preference, sizes, budgetCents, occasion, weather, wardrobe }
}

function show(data: Data, key: Exclude<TabField, 'wardrobe'>) {
  if (key === 'weather') return Math.round(data.weather.temp) + '°C · ' + data.weather.condition
  if (key === 'sizes') return Object.values(data.sizes ?? {}).join(', ')
  if (key === 'budgetCents') return data.budgetCents ? euro(data.budgetCents) : ''
  return data[key]
}

function describe(data: Data, key: TabField, changes: TabField[], values: TabReview['mineValues']) {
  changes.push(key)
  if (key !== 'wardrobe') values[key] = show(data, key)
}

export function fits(data: Data, guest: boolean) {
  const json = JSON.stringify(data)
  return guest
    ? json.length <= 2 * 1024 * 1024
    : new TextEncoder().encode(json).length <= 8 * 1024 * 1024
}

// JSON storage omits undefined properties. The server can reorder object
// keys, but the position of a garment or saved look is significant.
function comparable(value: unknown) {
  return JSON.stringify(value, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((key) => [key, v[key]]),
        )
      : v,
  )
}

type Wardrobe = ReturnType<typeof fields>['wardrobe']

function combineAdditions(base: Wardrobe, mine: Wardrobe, theirs: Wardrobe) {
  // Saving an item can initialize a previously absent shopping list.
  const before = comparable({ ...base, shopping: base.shopping ?? [] })
  function additions(branch: Wardrobe) {
    const count = branch.items.length - base.items.length
    if (count <= 0) return
    const prior = { ...branch, shopping: branch.shopping ?? [], items: branch.items.slice(count) }
    if (comparable(prior) !== before) return
    return branch.items.slice(0, count)
  }
  const left = additions(mine)
  const right = additions(theirs)
  if (!left || !right) return

  const items = [...left, ...theirs.items]
  if (new Set(items.map((item) => item.id)).size !== items.length) return
  // A photo of an identically named basic can also represent that staple.
  const keys = ownedBasicKeys(base.items)
  for (const group of [left, right]) {
    const added = ownedBasicKeys(group.filter((item) => !item.template))
    for (const item of group) {
      const { template, color, name } = item
      if (!template) continue
      const key = pieceKey({ template, color, name })
      if (added.has(key)) return
      added.add(key)
    }
    for (const key of added) {
      if (keys.has(key)) return
      keys.add(key)
    }
  }
  return { ...base, items }
}

export function planTabChanges(
  base: Data,
  mine: Data,
  theirs: Data,
  guest: boolean,
): { review: TabReview; combined?: Data; keepMine?: Data; keepTheirs?: Data } {
  const existing = new Set(base.items.map((item) => item.id))
  function counts(data: Data) {
    const personal = data.items.filter(isPersonal)
    const added = new Set(personal.map((item) => item.id).filter((id) => !existing.has(id)))
    return [personal.length, added.size]
  }
  const [mineCount, mineAdded] = counts(mine)
  const [theirsCount, theirsAdded] = counts(theirs)
  const review: TabReview = {
    mine: [],
    theirs: [],
    conflicts: [],
    canCombine: false,
    canKeepMine: false,
    mineValues: {},
    theirsValues: {},
    mineCount,
    theirsCount,
    mineAdded,
    theirsAdded,
  }
  const original = fields(base)
  const left = fields(mine)
  const right = fields(theirs)
  const result = { ...right }
  for (const key of Object.keys(original) as TabField[]) {
    const before = comparable(original[key])
    const a = comparable(left[key])
    const b = comparable(right[key])
    if (a !== before) describe(mine, key, review.mine, review.mineValues)
    if (b !== before) describe(theirs, key, review.theirs, review.theirsValues)
    if (a === before || a === b) continue
    if (b === before) Object.assign(result, { [key]: left[key] })
    else {
      const merged =
        key === 'wardrobe' && combineAdditions(original.wardrobe, left.wardrobe, right.wardrobe)
      if (merged) result.wardrobe = merged
      else review.conflicts.push(key)
    }
  }
  const [conflict] = review.conflicts
  if (review.conflicts.length > 1 || conflict === 'wardrobe') return { review }
  const { wardrobe, ...settings } = result
  const combined: Data = { ...settings, ...wardrobe }
  if (!combined.sizes) delete combined.sizes
  if (!combined.budgetCents) delete combined.budgetCents
  if (!fits(combined, guest)) return { review }
  const combinedCount = combined.items.filter(isPersonal).length
  if (conflict) {
    // The unresolved field still holds their value. Both options preserve
    // every other change, and differ only in this setting.
    const keepMine = { ...combined, [conflict]: mine[conflict] }
    if (!fits(keepMine, guest)) return { review }
    review.canKeepMine = true
    review.combinedCount = combinedCount
    return { review, keepMine, keepTheirs: combined }
  }
  review.combinedCount = combinedCount
  review.canCombine = true
  return { review, combined }
}
