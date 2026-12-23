import { namedKind } from './kinds.ts'
import { examples, sameType } from './purchase.ts'
import { freshData, hasButtons, isPersonal, type Category, type Piece } from './stylist.ts'

export type Basic = {
  template: string
  label: string
  category: Category
  color: string
  colors: string[]
}

const sources = new Map([...freshData().items, ...examples].map((p) => [p.id, p]))
function basic(template: string, label: string, others: string[] = []): Basic {
  const { category, color } = sources.get(template)!
  return { template, label, category, color, colors: [color, ...others] }
}

// The first row is a wearable combination. The others cover everyday staples.
// A one-color style uses its original image, including stripes or contrasting trim.
export const basicCatalog = [
  basic('tee', 'T-shirt', ['Black', 'Gray', 'Navy', 'Blue', 'Pink', 'Green', 'Red']),
  basic('jeans', 'Jeans', ['Light blue', 'Navy', 'Black', 'Gray', 'White', 'Cream', 'Brown']),
  basic('sneakers', 'Sneakers'),
  basic('knit', 'Sweater', ['Cream', 'Black', 'Gray', 'Navy', 'Green', 'Pink', 'Burgundy']),
  basic('pants', 'Trousers', ['Navy', 'Gray', 'Beige', 'Cream', 'Brown', 'Olive', 'White']),
  basic('shirt', 'Shirt', ['White', 'Black', 'Navy', 'Blue', 'Gray', 'Pink', 'Beige']),
  basic('blazer', 'Blazer', ['Black', 'Navy', 'Cream', 'Beige', 'Brown', 'Burgundy', 'White']),
  basic('cherry', 'Cardigan', ['Yellow', 'Cream', 'Gray', 'Black', 'Navy', 'Pink', 'Green']),
  basic('dress', 'Dress', ['Navy', 'Red', 'Green', 'Pink', 'Purple', 'Burgundy', 'Blue']),
  basic('utility', 'Jacket', ['Black', 'Beige', 'Navy', 'Brown', 'Green', 'Gray', 'Blue']),
  basic('satin', 'Midi skirt', ['Black', 'Beige', 'Brown', 'Navy', 'Green', 'Burgundy', 'Pink']),
  basic('boots', 'Ankle boots'),
  basic('trench', 'Trench coat', ['Black', 'Navy', 'Gray', 'Brown', 'Olive']),
  basic('bomber', 'Bomber', ['Black', 'Navy', 'Gray', 'Olive', 'Burgundy']),
  basic('loafers', 'Loafers'),
  basic('heels', 'Heels'),
  basic('blackbag', 'Handbag', ['Brown', 'Beige', 'White', 'Red', 'Olive', 'Navy', 'Burgundy']),
  basic('tote', 'Tote bag', ['Black', 'Cream', 'Navy', 'Burgundy', 'Olive']),
  basic('redbag', 'Shoulder bag'),
  basic('glasses', 'Sunglasses'),
  basic('hoops', 'Hoops'),
]
const byTemplate = new Map(basicCatalog.map((b) => [b.template, b]))

export function basicName(basic: Basic, color: string) {
  return color + ' ' + (basic.template === 'tee' ? 'T-shirt' : basic.label.toLowerCase())
}

export function basicPiece(template: string, color: string, id: string): Piece {
  const basic = byTemplate.get(template)
  const source = sources.get(template)
  if (!basic || !source || !basic.colors.includes(color)) throw new Error('Invalid wardrobe basic')
  return {
    id,
    template,
    name: basicName(basic, color),
    category: basic.category,
    color,
    style: source.style,
    // These are visual approximations. Never copy a reference vector or assume fabric.
    material: template === 'jeans' ? 'Denim' : '',
    ...(hasButtons(source) && { buttonFront: true }),
  }
}

export function basicKey(template: string, color: string) {
  return template + '|' + color.toLowerCase().trim()
}

// A hoodie and a sweater share an illustration but are two different pieces.
export function pieceKey({ template, color, name }: { template: string; color: string; name: string }) {
  const kind = namedKind(template, name)
  return basicKey(template, color) + (kind ? '|' + kind : '')
}

export function ownedBasicKeys(owned: Piece[]) {
  const keys = new Set<string>()
  const uploads = new Set<string>()
  for (const p of owned) {
    if (!isPersonal(p)) continue
    const { template, color, name } = p
    if (template) keys.add(pieceKey({ template, color, name }))
    else uploads.add([p.category, p.name.trim().toLowerCase(), p.color.trim().toLowerCase()].join('|'))
  }
  for (const b of basicCatalog) {
    for (const color of b.colors) {
      if (uploads.has([b.category, basicName(b, color).toLowerCase(), color.toLowerCase()].join('|'))) {
        keys.add(basicKey(b.template, color))
      }
    }
  }
  return keys
}

export type BasicChoice = { template: string; color: string }
export function collectBasics(choices: BasicChoice[], owned: Piece[], nextId: () => string) {
  const seen = ownedBasicKeys(owned)
  const items: Piece[] = []
  for (const { template, color } of choices) {
    const key = basicKey(template, color)
    if (seen.has(key)) continue
    seen.add(key)
    items.push(basicPiece(template, color, nextId()))
  }
  return items
}

// A store check needs useful pairings as well as an alternative to compare.
// Move unowned staples that complete the outfit first. Keep order stable
// while the shopper taps through the list and never preselect anything.
export function suggestedBasics(owned: Piece[], candidate?: Piece) {
  const available = owned.filter((p) => isPersonal(p) && !p.laundry)
  if (candidate) available.push(candidate)
  if (!available.length) return basicCatalog
  const existing = ownedBasicKeys(owned)
  const missing = (category: Category) => !available.some((p) => p.category === category)
  const options = basicCatalog.filter((b) => !existing.has(basicKey(b.template, b.color)))
  const first = new Set<Basic>()
  function offer(b?: Basic) {
    if (b) first.add(b)
  }
  const offerCategory = (category: Category) => offer(options.find((b) => b.category === category))
  if (missing('Dresses')) {
    if (missing('Tops')) offerCategory('Tops')
    if (missing('Bottoms')) offerCategory('Bottoms')
  }
  if (missing('Shoes')) offerCategory('Shoes')
  if (candidate) {
    offer(options.find((b) => sameType(candidate, basicPiece(b.template, b.color, 'preview'))))
    if (candidate.category === 'Dresses') offerCategory('Bags')
  }
  return [...new Set([...first, ...options, ...basicCatalog])]
}
