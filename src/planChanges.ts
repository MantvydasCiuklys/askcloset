import { isPersonal, keyFor, type Data, type Look, type Weather } from './stylist.ts'

export type PlanChange = {
  additions: Data['plan']
  // Only these dates have been displayed as sample replacements in the preview.
  replaceSamples: string[]
  trip?: { start: string; count: number; sample: boolean; expected?: Weather }
}

function entirely(look: Look, ids: Set<string>) {
  return look.ids.length > 0 && look.ids.every((id) => ids.has(id))
}

export function previewWardrobe(data: Data, dates: string[]) {
  // A personally added item and a catalog sample may look identical. Only a
  // plan made entirely of known sample IDs can be treated as replaceable.
  const replaceSamples: string[] = []
  if (!data.items.some(isPersonal)) return { data, replaceSamples }
  const sampleIds = new Set(data.items.filter((p) => !isPersonal(p)).map((p) => p.id))
  for (const date of dates) {
    if (data.plan[date] && entirely(data.plan[date], sampleIds)) replaceSamples.push(date)
  }
  if (!replaceSamples.length) return { data, replaceSamples }
  const plan = { ...data.plan }
  for (const date of replaceSamples) delete plan[date]
  return { data: { ...data, plan }, replaceSamples }
}

// Re-check against the latest snapshot on save. No previous personal plan
// may be changed by a batch suggestion, even if its preview is out of date.
export function acceptSuggestions(data: Data, change: PlanChange) {
  const personal = new Set(data.items.filter((p) => isPersonal(p) && !p.laundry).map((p) => p.id))
  const samples = new Set(data.items.filter((p) => !isPersonal(p) && !p.laundry).map((p) => p.id))
  const replace = new Set(previewWardrobe(data, change.replaceSamples).replaceSamples)
  const plan = { ...data.plan }
  const changed: string[] = []
  const usable = data.items.some(isPersonal) ? personal : samples
  for (const [date, look] of Object.entries(change.additions)) {
    if (plan[date] && !replace.has(date)) continue
    if (!entirely(look, usable)) continue
    plan[date] = look
    changed.push(date)
  }
  return { plan, changed }
}

// Moving onto a planned day trades the two outfits, so neither plan is lost.
export function movePlan(plan: Data['plan'], from: string, to: string): Data['plan'] {
  const { [from]: look, [to]: other, ...rest } = plan
  if (!look || from === to) return plan
  return { ...rest, [to]: look, ...(other && { [from]: other }) }
}

export const distinctOutfits = (looks: Look[]) => new Set(looks.map(keyFor)).size
