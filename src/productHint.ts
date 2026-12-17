import { describeFind, findShades } from './describeFind.ts'
import { productLink } from './journal.ts'

// Work exclusively with the path of a validated, user-supplied link.
// Never contact a retailer, treat a query parameter as item evidence, or
// copy arbitrary path text (account names, IDs, markup) into a description.
export function productHint(input: string) {
  const validated = productLink(input)
  if (!validated) return
  const path = new URL(validated).pathname
  // Stores often put one or more identifiers after the product's name.
  for (const part of path.split('/').filter(Boolean).slice(-5).reverse()) {
    if (part.length > 260) continue
    let words: string
    try {
      words = decodeURIComponent(part).replace(/[_.+]+/g, ' ')
    } catch {
      continue
    }
    const { basic, approximate, color, material } = describeFind(words)
    if (!basic) continue
    // "black-and-white" may mean a print or two variants. Ask the shopper.
    const shade = findShades(words).length === 1 ? color : undefined
    const name = basic.label === 'T-shirt' ? basic.label : basic.label.toLowerCase()
    const phrase = [shade, material?.toLowerCase(), name].filter(Boolean).join(' ')
    const text = phrase.charAt(0).toUpperCase() + phrase.slice(1)
    return { basic, color: shade, material, approximate, text }
  }
}
