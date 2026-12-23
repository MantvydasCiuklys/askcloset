import type { Category, Data } from './stylist.ts'

export const sizeKinds = ['Tops', 'Bottoms', 'Shoes'] as const
export type Sizes = Partial<Record<(typeof sizeKinds)[number], string>>

// Dresses and jackets are cut to the same size as a top. Bags have none.
export function sizeFor({ sizes }: Pick<Data, 'sizes'>, category: Category) {
  const kind = category === 'Dresses' || category === 'Outerwear' ? 'Tops' : category
  return sizes?.[kind as keyof Sizes]
}

// Only what was filled in. An empty profile stores nothing at all.
export function cleanSizes(sizes: Sizes): Sizes | undefined {
  const kept = sizeKinds.flatMap((kind) => {
    const size = sizes[kind]?.trim()
    return size ? [[kind, size]] : []
  })
  return kept.length ? Object.fromEntries(kept) : undefined
}
