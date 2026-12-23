import { withEnglishName } from './foreignWords.ts'
import { dailyPicks, type Preset } from './dailyRanking.ts'
import { styleNotes } from './styleNotes.ts'
import { compactWears } from './wear.ts'
export const categories = [
  'Tops',
  'Bottoms',
  'Outerwear',
  'Dresses',
  'Shoes',
  'Bags',
  'Accessories',
] as const
export const occasions = ['Everyday', 'Work', 'Date night', 'Weekend', 'Evening', 'Travel'] as const
export const styles = [
  'Any style',
  'Casual',
  'Classic',
  'Minimal',
  'Sporty',
  'Elegant',
  'Streetwear',
] as const
export const conditions = ['Sunny', 'Partly cloudy', 'Cloudy', 'Rainy', 'Snowy'] as const
export type Category = (typeof categories)[number]
export type Occasion = (typeof occasions)[number]
export type Style = (typeof styles)[number]
export interface Piece {
  visual?: number[]
  appearance?: string
  // Non-image matching descriptors. Their lifetime follows the saved model.
  scanAppearance?: { front: string; back?: string }
  id: string
  name: string
  category: Category
  color: string
  material: string
  materialEstimated?: boolean
  style: Style
  buttonFront?: boolean
  tagSuggestion?: { name: string; category: Category }
  laundry?: boolean
  // Put away for the season. Still owned, but left out of new outfits.
  stored?: boolean
  // The owner's own words, such as a size or brand. Never sent for styling.
  note?: string
  // What the owner paid. A piece bought through a check keeps its price on the purchase.
  paidCents?: number
  photo?: string
  modelId?: string
  // An owner-selected illustration. The piece's own id remains stable if a photo replaces it.
  template?: string
}
export function isPersonal(p: Piece): boolean {
  return !!(p.photo || p.template)
}
export function canButton(p: Piece) {
  return ['Tops', 'Outerwear', 'Dresses'].includes(p.category)
}
export function hasButtons(p: Piece) {
  if (!canButton(p)) return false
  // Keep the known details of older sample garments. A manual correction takes precedence.
  return (
    p.buttonFront ??
    (['cherry', 'butter', 'shirt'].includes(p.template ?? p.id) || /\bbuttons?\b/i.test(p.name))
  )
}
export type Weather = {
  temp: number
  condition: (typeof conditions)[number]
  city?: string
  lat?: number
  lon?: number
  updated?: number
}
export type Look = {
  ids: string[]
  title: string
  story: string
  occasion: Occasion
  // The title is the owner's own, so a change of pieces keeps it.
  named?: boolean
}
export type Wear = Pick<Look, 'ids' | 'occasion'> & { date: string }
export type Data = {
  worn?: Wear[]
  packing?: {
    start: string
    count: number
    sample: boolean
    days: Record<string, string[]>
    checked: string[]
    // Things that are not in the wardrobe, such as a charger.
    extras?: { name: string; packed: boolean }[]
    // The weather chosen for all its days, when it differs from home.
    expected?: Weather
  }[]
  shopping?: import('./journal').ShoppingEntry[]
  items: Piece[]
  saved: Look[]
  plan: Record<string, Look>
  // The owner's own words about a day, such as an event.
  notes?: Record<string, string>
  ratings: Record<string, number>
  name: string
  // The sizes the owner wears, to have at hand in a store.
  sizes?: import('./sizes').Sizes
  // What the owner wants to spend on clothes in a month, if they set a limit.
  budgetCents?: number
  preference: Style
  weather: Weather
  occasion: Occasion
  firstDay: string
}
export function localDate(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
export const keyFor = (look: Pick<Look, 'ids'>) => [...look.ids].sort().join('|')
export const partOf = (list: Piece[], look: Pick<Look, 'ids'>) =>
  look.ids.flatMap((id) => list.find((p) => p.id === id) ?? [])
export const freshData = (): Data => ({
  name: '',
  preference: 'Any style',
  occasion: 'Everyday',
  weather: { temp: 18, condition: 'Partly cloudy' },
  items: catalog.map(([id, name, category, color, material, style]) => ({
    id,
    name,
    category,
    color,
    material,
    style,
  })),
  saved: [],
  plan: {},
  ratings: {},
  firstDay: localDate(),
})
type Row = [string, string, Category, string, string, Style]
const catalog: Row[] = [
  ['breton', 'Breton sweater', 'Tops', 'Cream', 'Wool', 'Classic'],
  ['redbag', 'Burgundy shoulder bag', 'Bags', 'Burgundy', 'Leather', 'Elegant'],
  ['shirt', 'Striped Oxford shirt', 'Tops', 'Light blue', 'Cotton', 'Classic'],
  ['loafers', 'Penny loafers', 'Shoes', 'Brown', 'Leather', 'Classic'],
  ['butter', 'Butter cardigan', 'Tops', 'Yellow', 'Wool', 'Casual'],
  ['pants', 'Tailored trousers', 'Bottoms', 'Black', 'Wool', 'Minimal'],
  ['utility', 'Utility jacket', 'Outerwear', 'Olive', 'Cotton', 'Streetwear'],
  ['sneakers', 'Court sneakers', 'Shoes', 'White', 'Leather', 'Sporty'],
  ['blazer', 'Tailored blazer', 'Outerwear', 'Gray', 'Wool', 'Classic'],
  ['satin', 'Satin midi skirt', 'Bottoms', 'Cream', 'Silk', 'Elegant'],
  ['tote', 'Suede tote', 'Bags', 'Brown', 'Suede', 'Casual'],
  ['tee', 'White crew tee', 'Tops', 'White', 'Cotton', 'Minimal'],
  ['cream', 'Ecru jeans', 'Bottoms', 'Cream', 'Denim', 'Classic'],
  ['knit', 'Crew neck sweater', 'Tops', 'Red', 'Cashmere', 'Casual'],
  ['trench', 'Belted trench', 'Outerwear', 'Beige', 'Cotton', 'Classic'],
  ['heels', 'Slingback heels', 'Shoes', 'Beige', 'Leather', 'Elegant'],
  ['dress', 'Black midi dress', 'Dresses', 'Black', 'Silk', 'Elegant'],
  ['hoops', 'Gold hoops', 'Accessories', 'Gold', 'Metal', 'Elegant'],
  ['suede', 'Suede jacket & tee', 'Outerwear', 'Brown', 'Suede', 'Casual'],
  ['jeans', 'Relaxed jeans', 'Bottoms', 'Blue', 'Denim', 'Casual'],
  ['blackbag', 'Crescent bag', 'Bags', 'Black', 'Leather', 'Minimal'],
  ['burgundy', 'Retro sneakers', 'Shoes', 'Burgundy', 'Suede', 'Sporty'],
  ['glasses', 'Oval sunglasses', 'Accessories', 'Black', 'Acetate', 'Minimal'],
]
const sets: [string, string, string, Occasion, number][] = [
  [
    'suede jeans burgundy blackbag glasses',
    'Off-duty chic',
    'Soft suede and relaxed denim keep things easy, with burgundy sneakers for a pop of color.',
    'Everyday',
    18,
  ],
  [
    'breton cream loafers redbag glasses',
    'Parisian ease',
    'The stripes give cream denim a crisp edge. Let the burgundy bag break up the neutrals.',
    'Everyday',
    17,
  ],
  [
    'shirt pants loafers blackbag hoops',
    'Modern classic',
    'Tuck the shirt into your trousers to play up the waist. Gold hoops add a little warmth.',
    'Work',
    19,
  ],
  [
    'butter jeans sneakers tote glasses',
    'Soft focus',
    'Balance the chunky knit with loose denim. The warm suede tote picks up the buttery yellow.',
    'Weekend',
    16,
  ],
  [
    'dress heels redbag hoops',
    'After hours',
    'Let the black dress set the tone. A wine-colored bag and gold hoops catch the light.',
    'Evening',
    21,
  ],
  [
    'knit satin heels blackbag hoops',
    'Red velvet',
    'A loose front tuck lets the satin fall freely under the bold red knit.',
    'Date night',
    17,
  ],
  [
    'utility tee jeans sneakers tote',
    'City explorer',
    'Keep the jacket open over the white tee. Roomy denim and flat sneakers leave you free to roam.',
    'Travel',
    14,
  ],
  [
    'trench breton pants loafers redbag',
    'London layers',
    'The long trench frames the stripes. Roll the cuffs back to show a hint of knit.',
    'Work',
    10,
  ],
  [
    'blazer tee jeans loafers blackbag',
    'Tailored ease',
    'A structured blazer dresses up a white tee and faded denim. Finish with polished loafers.',
    'Everyday',
    15,
  ],
  [
    'tee cream sneakers redbag glasses',
    'Light and bright',
    'Pair two shades of white and let the dark red shoulder bag stand out.',
    'Weekend',
    26,
  ],
]

export function makeLook(parts: Piece[], occasion: Occasion, weather?: Weather): Look {
  return { ids: parts.map((p) => p.id), occasion, ...styleNotes(parts, occasion, weather) }
}

// Pinning a sample explicitly switches from the personal closet to the demo.
export function closetItems(items: Piece[], pin?: string) {
  const pinned = pin && items.find((p) => p.id === pin)
  const personal = pinned ? isPersonal(pinned) : items.some(isPersonal)
  return items.filter((p) => isPersonal(p) === personal)
}

// What a new outfit may use. A piece that is put away appears only when it is asked for.
export const stylingItems = (items: Piece[], pin?: string) =>
  closetItems(items, pin).filter((p) => !p.stored || p.id === pin)

type WardrobeGap = { hint: string; action?: string; category?: Category; laundry?: boolean }

// Only send someone straight to one category when it is the last missing piece.
export function wardrobeGap(
  wardrobe: Piece[],
  requiredIds: readonly string[] = [],
): WardrobeGap | undefined {
  // A dress can complete the wardrobe, but it cannot finish a look that
  // has a locked shirt or pair of trousers.
  const separates = wardrobe.some(
    (p) => requiredIds.includes(p.id) && (p.category === 'Tops' || p.category === 'Bottoms'),
  )
  const items = separates ? wardrobe.filter((p) => p.category !== 'Dresses') : wardrobe
  const clean = items.filter((p) => !p.laundry)
  if (!clean.length) return
  const has = (category: Category, pool = clean) => pool.some((p) => p.category === category)
  const fullLook = (pool: Piece[]) =>
    has('Shoes', pool) && (has('Dresses', pool) || (has('Tops', pool) && has('Bottoms', pool)))
  if (fullLook(clean)) return
  if (fullLook(items))
    return { hint: 'You have a complete look once your laundry is clean.', laundry: true }
  if (!has('Dresses') && !has('Tops') && !has('Bottoms')) {
    return {
      hint: has('Shoes')
        ? 'Add a dress or a top and bottoms to complete a look.'
        : 'Try adding a dress and shoes, or a top, jeans and shoes.',
    }
  }
  const missing: Category[] = []
  if (!has('Dresses')) {
    if (!has('Tops')) missing.push('Tops')
    if (!has('Bottoms')) missing.push('Bottoms')
  }
  if (!has('Shoes')) missing.push('Shoes')
  const names = missing.map((category) => (category === 'Tops' ? 'a top' : category.toLowerCase()))
  const action = 'Add ' + names.join(' and ')
  return {
    action,
    hint: action + ' to complete a look.',
    category: missing.length === 1 ? missing[0] : undefined,
  }
}

export function wardrobeHint(wardrobe: Piece[], requiredIds: readonly string[] = []) {
  return wardrobeGap(wardrobe, requiredIds)?.hint
}

function sampleLooks(data: Data, items: Piece[], style: Style, fixed: boolean, day: string): Preset[] {
  if (!items.length || items.some(isPersonal)) return []
  const available = new Set(
    items
      .filter((p) =>
        catalog.some(
          ([id, name, category, color, material]) =>
            p.id === id &&
            p.category === category &&
            p.color === color &&
            p.material === material &&
            p.name === name,
        ),
      )
      .map((p) => p.id),
  )
  const { occasion, weather } = data
  return sets.flatMap(([raw, title, story, event, temp], i) => {
    const ids = raw.split(' ')
    if (!ids.every((id) => available.has(id)) || Math.abs(temp - weather.temp) > 7) return []
    const first =
      i === 0 &&
      data.firstDay === day &&
      occasion === 'Everyday' &&
      style === 'Any style' &&
      !fixed &&
      weather.temp >= 15 &&
      weather.temp <= 21 &&
      !Object.keys(data.ratings).length
    return [
      { look: { ids, title, story, occasion }, starter: first, bonus: event === occasion ? 2 : 0.5 },
    ]
  })
}

export function recommend(
  data: Data,
  style: Style,
  pin: string | undefined,
  round: number,
  day = localDate(),
  keep: readonly string[] = [],
): Look[] {
  const required = new Set(pin ? [pin, ...keep] : keep)
  const items = stylingItems(data.items, pin ?? keep[0])
    .filter((p) => !p.laundry)
    .map(withEnglishName)
  if (!items.length) return []
  const samples = sampleLooks(data, items, style, required.size > 0, day)
  return dailyPicks(items, data, style, required, day, round, samples).map(
    (c) =>
      c.preset ??
      makeLook(
        c.parts.map((o) => o.item),
        data.occasion,
        data.weather,
      ),
  )
}
export function removePieces(data: Data, ids: string[]): Data {
  const removed = new Set(ids)
  const keepPiece = (id: string) => !removed.has(id)
  const keep = (look: Look) => look.ids.every(keepPiece)
  const items = data.items.filter((p) => keepPiece(p.id))
  const remaining = new Set(items.map((p) => p.id))
  return {
    ...data,
    items,
    saved: data.saved.filter(keep),
    worn: data.worn && compactWears(data.worn, (id) => remaining.has(id)),
    ratings: Object.fromEntries(
      Object.entries(data.ratings).filter(([k]) => k.split('|').every(keepPiece)),
    ),
    plan: Object.fromEntries(Object.entries(data.plan).filter(([, look]) => keep(look))),
  }
}
