import { knownFabric } from './fabric.ts'
import type { Piece } from './stylist.ts'

export type Match = { piece: Piece; reason: string }
export type LabeledMatch = Match & {
  label: string
  details?: string
  position?: number
}

const key = (text: string) => text.trim().replace(/\s+/g, ' ').normalize().toLowerCase()

// Number within a name, in recommendation order. The same numbers must appear
// in the small photo strip and the full list, even when the strip shows only one.
export function matchLabels(matches: readonly Match[]): LabeledMatch[] {
  const groups = new Map<
    string,
    { colors: Set<string>; categories: Set<string>; count: number; next: number }
  >()
  for (const { piece } of matches) {
    const name = key(piece.name)
    const group = groups.get(name) ?? {
      colors: new Set<string>(),
      categories: new Set<string>(),
      count: 0,
      next: 0,
    }
    group.count++
    group.colors.add(key(piece.color))
    group.categories.add(piece.category)
    groups.set(name, group)
  }

  return matches.map(({ piece, reason }) => {
    const group = groups.get(key(piece.name))!
    const laundry = piece.laundry ? 'In laundry' : piece.stored ? 'Put away' : ''
    if (group.count === 1)
      return { piece, reason, label: [piece.name, laundry].filter(Boolean).join(', ') }

    const position = ++group.next
    const details = [
      group.categories.size > 1 && piece.category,
      group.colors.size > 1 && piece.color.trim(),
      knownFabric(piece).trim() || 'Material unknown',
      piece.style !== 'Any style' && piece.style,
      laundry,
    ].filter(Boolean)
    const label = [piece.name, ...details, position + ' of ' + group.count].join(', ')
    return { piece, reason, label, details: details.join(' · '), position }
  })
}
