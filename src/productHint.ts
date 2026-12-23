import { describeFind, findShades } from './describeFind.ts'
import { productLink } from './journal.ts'

function readable(part: string) {
  if (part.length > 260) return
  try {
    return decodeURIComponent(part).replace(/[_.+]+/g, ' ')
  } catch {
    return
  }
}

// Work exclusively with the path of a validated, user-supplied link
// and the words shared with it.
// Never contact a retailer, treat a query parameter as item evidence, or
// copy arbitrary path text (account names, IDs, markup) into a description.
export function productHint(input: string, clue = '') {
  const validated = productLink(input)
  if (!validated) return
  const path = new URL(validated).pathname
  // Words shared along with the link fill in what its address leaves out.
  const hinted = findShades(clue).length === 1 ? describeFind(clue).color : undefined
  // Stores often put one or more identifiers after the product's name.
  const parts = path.split('/').filter(Boolean).slice(-5).reverse()
  for (const words of [...parts.map(readable), clue]) {
    if (!words) continue
    const { basic, approximate, kind, color, material } = describeFind(words)
    if (!basic) continue
    // "black-and-white" may mean a print or two variants. Ask the shopper.
    const named = findShades(words).length
    const shade = named === 1 ? color : named ? undefined : hinted
    const name = kind ?? (basic.label === 'T-shirt' ? basic.label : basic.label.toLowerCase())
    const fabric = material?.toLowerCase() ?? ''
    const phrase = [shade, !name.includes(fabric) && fabric, name].filter(Boolean).join(' ')
    const text = phrase.charAt(0).toUpperCase() + phrase.slice(1)
    return { basic, color: shade, material, approximate, kind, text }
  }
}
