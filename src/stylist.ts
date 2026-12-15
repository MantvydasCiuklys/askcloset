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
  id: string
  name: string
  category: Category
  color: string
  material: string
  style: Style
  buttonFront?: boolean
  tagSuggestion?: { name: string; category: Category }
  laundry?: boolean
  photo?: string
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
export type Look = { ids: string[]; title: string; story: string; occasion: Occasion }
export type Data = {
  shopping?: import('./journal').ShoppingEntry[]
  items: Piece[]
  saved: Look[]
  plan: Record<string, Look>
  ratings: Record<string, number>
  name: string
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
const affinity: Record<Occasion, Style[]> = {
  Everyday: ['Casual', 'Minimal', 'Classic'],
  Weekend: ['Casual', 'Streetwear', 'Sporty'],
  Work: ['Classic', 'Minimal', 'Elegant'],
  'Date night': ['Elegant', 'Classic', 'Minimal'],
  Evening: ['Elegant', 'Minimal'],
  Travel: ['Sporty', 'Casual', 'Streetwear'],
}
const bright = ['Red', 'Orange', 'Yellow', 'Purple', 'Pink', 'Green']
function warmth(p: Piece) {
  if (p.category === 'Outerwear') return 9
  if (/wool|cashmere/i.test(p.material)) return 5
  if (/sweater|jeans|hoodie|cardigan|denim|sweatshirt/i.test(p.name)) return 3
  return 0
}
function rng(text: string) {
  let s = 5
  for (const c of text) s = (s * 31 + c.charCodeAt(0)) | 0
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0
    return s / 4294967296
  }
}

export function makeLook(parts: Piece[], occasion: Occasion): Look {
  const ids = parts.map((p) => p.id)
  const base = parts.find((p) => ['Dresses', 'Tops', 'Outerwear'].includes(p.category)) ?? parts[0]
  const accent = parts.find((p) => p.category === 'Bags') ?? parts.find((p) => p.category === 'Shoes')
  const colored = parts.find((p) => bright.includes(p.color))
  const title = colored
    ? colored.color + ' accents'
    : parts.some((p) => p.category === 'Dresses')
      ? 'Simple elegance'
      : parts.some((p) => p.category === 'Outerwear')
        ? 'Effortless layers'
        : {
            Everyday: 'Everyday ease',
            Work: 'Clean lines',
            Weekend: 'Weekend rhythm',
            Travel: 'On the move',
            Evening: 'Evening edit',
            'Date night': 'A little romance',
          }[occasion]
  const other =
    parts.find((p) => p.category === 'Bottoms' && p !== base) ??
    parts.find((p) => p !== base && p !== accent)
  const tip = accent && base !== accent ? ' Finish with your ' + accent.name.toLowerCase() + '.' : ''
  const story = other
    ? 'Pair your ' + base.name.toLowerCase() + ' with your ' + other.name.toLowerCase() + '.' + tip
    : 'Start with your ' + base.name.toLowerCase() + '.' + tip
  return { ids, occasion, title, story }
}

// Pinning a sample explicitly switches from the personal closet to the demo.
export function stylingItems(items: Piece[], pin?: string) {
  const pinned = pin && items.find((p) => p.id === pin)
  const personal = pinned ? isPersonal(pinned) : items.some(isPersonal)
  return items.filter((p) => isPersonal(p) === personal)
}

export function wardrobeHint(items: Piece[]) {
  const clean = items.filter((p) => !p.laundry)
  if (!clean.length) return
  const has = (category: Category, pool = clean) => pool.some((p) => p.category === category)
  const fullLook = (pool: Piece[]) =>
    has('Shoes', pool) && (has('Dresses', pool) || (has('Tops', pool) && has('Bottoms', pool)))
  if (fullLook(clean)) return
  if (fullLook(items)) return 'You have a complete look once your laundry is clean.'
  if (!has('Dresses') && !has('Tops') && !has('Bottoms')) {
    return has('Shoes')
      ? 'Add a dress or a top and bottoms to complete a look.'
      : 'Try adding a dress and shoes, or a top, jeans and shoes.'
  }
  const missing: string[] = []
  if (!has('Dresses')) {
    if (!has('Tops')) missing.push('a top')
    if (!has('Bottoms')) missing.push('bottoms')
  }
  if (!has('Shoes')) missing.push('shoes')
  return 'Add ' + missing.join(' and ') + ' to complete a look.'
}

export function recommend(
  data: Data,
  style: Style,
  pin: string | undefined,
  round: number,
  day = localDate(),
): Look[] {
  const { occasion, weather, ratings } = data
  const items = stylingItems(data.items, pin).filter((p) => !p.laundry)
  const byId = new Map(items.map((p) => [p.id, p]))
  if (!items.length || (pin && !byId.has(pin))) return []
  const random = rng([day, occasion, style, pin, round].join(':'))
  const preferred = style
  const likes = new Map<string, number>()
  const preferences = new Map<string, number>()
  const features = (p: Piece) => [p.style, p.color, p.material].filter(Boolean)
  // Learn from other outfits with a similar palette, material or cut.
  function learn(id: string, weight: number) {
    likes.set(id, (likes.get(id) ?? 0) + weight)
    const piece = byId.get(id)
    if (piece)
      for (const tag of features(piece)) preferences.set(tag, (preferences.get(tag) ?? 0) + weight)
  }
  for (const outfit of data.saved) for (const id of outfit.ids) learn(id, 0.4)
  for (const [key, r] of Object.entries(ratings)) {
    for (const id of key.split('|')) learn(id, r)
  }
  const scores = new Map(
    items.map((p) => {
      const taste = Math.max(-3, Math.min(3, likes.get(p.id) ?? 0))
      const match = features(p).reduce((sum, tag) => sum + Math.tanh((preferences.get(tag) ?? 0) / 3), 0)
      let point =
        (affinity[occasion].includes(p.style) ? 1.2 : 0) +
        (preferred === p.style ? 3 : 0) +
        taste * 1.1 +
        match * 0.5
      if (
        ['Rainy', 'Snowy'].includes(weather.condition) &&
        /suede|sandals|sunglasses|silk/i.test(p.material + ' ' + p.name)
      )
        point -= 6
      if (weather.temp > 23 && warmth(p) >= 5) point -= 4
      if (weather.temp < 11 && warmth(p) >= 5) point += 2
      if (weather.temp < 11 && /t-shirt|tee|sandal|heels|shorts|satin/i.test(p.name)) point -= 5
      if (occasion === 'Work' && /blazer|trousers|shirt|loafer/i.test(p.name)) point += 1.3
      if (['Evening', 'Date night'].includes(occasion) && /dress|heels|skirt/i.test(p.name)) point += 2
      return [p.id, point]
    }),
  )
  const options = new Map<string, { look: Look; score: number }>()
  function add(
    parts: Piece[],
    bonus = 0,
    ideal = 26 - parts.reduce((s, p) => s + warmth(p), 0),
    preset?: Look,
  ) {
    if (!parts.length || (pin && !parts.some((p) => p.id === pin))) return
    const look = preset ?? makeLook(parts, occasion)
    const key = keyFor(look)
    if (options.has(key)) return
    const bold = new Set(parts.filter((p) => bright.includes(p.color)).map((p) => p.color))
    const missesStyle = preferred !== 'Any style' && !parts.some((p) => p.style === preferred)
    const score =
      (parts.reduce((s, p) => s + scores.get(p.id)!, 0) * 4) / parts.length -
      (missesStyle ? 8 : 0) -
      (ratings[key] === -1 ? 25 : 0) +
      bonus -
      Math.abs(weather.temp - ideal) * 0.45 -
      Math.max(0, bold.size - 1) * 3 +
      random() * (round === 0 ? 2 : 5) +
      (ratings[key] ?? 0) * 3
    options.set(key, { look, score })
  }
  sets.forEach(([raw, title, story, event, temp], i) => {
    const ids = raw.split(' ')
    if (
      !ids.every(
        (id) => byId.has(id) && byId.get(id)!.category === catalog.find((r) => r[0] === id)?.[2],
      )
    )
      return
    const first =
      i === 0 &&
      data.firstDay === day &&
      round === 0 &&
      occasion === 'Everyday' &&
      preferred === 'Any style' &&
      !pin &&
      weather.temp >= 15 &&
      weather.temp <= 21 &&
      !['Rainy', 'Snowy'].includes(weather.condition) &&
      !Object.keys(ratings).length &&
      !items.some(isPersonal)
    const bonus = first ? 30 : (round === 0 ? 3 : 0) + (event === occasion ? 3 : 0)
    add(
      ids.map((id) => byId.get(id)!),
      bonus,
      temp,
      { ids, title, story, occasion },
    )
  })
  const pools = Object.fromEntries(
    categories.map((cat) => [cat, items.filter((p) => p.category === cat)]),
  ) as Record<Category, Piece[]>
  const fixed = pin ? byId.get(pin) : null
  function pick(c: Category) {
    if (fixed?.category === c) return fixed
    const pool = pools[c]
    return pool[Math.floor(random() * pool.length)]
  }
  for (let n = 0; n < 200; n++) {
    const dress =
      fixed?.category === 'Dresses' ||
      (!!pools.Dresses.length &&
        !['Bottoms', 'Tops'].includes(fixed?.category ?? '') &&
        (!pools.Tops.length ||
          !pools.Bottoms.length ||
          random() < (['Date night', 'Evening'].includes(occasion) ? 0.6 : 0.12)))
    const outer =
      !pools.Tops.length ||
      weather.temp < 14 ||
      fixed?.category === 'Outerwear' ||
      random() < (weather.temp > 22 ? 0.03 : 0.24)
        ? pick('Outerwear')
        : null
    if (outer?.id === 'suede' && (dress || fixed?.category === 'Tops')) continue
    const base = dress
      ? [pick('Dresses')]
      : [outer?.id === 'suede' ? null : pick('Tops'), pick('Bottoms')]
    const parts = [outer, ...base, pick('Shoes'), pick('Bags'), pick('Accessories')].filter(
      (p): p is Piece => !!p,
    )
    add(parts)
  }
  if (!options.size) add(fixed ? [fixed] : [items[0]])
  const out: Look[] = []
  while (out.length < 5 && options.size) {
    let best = -Infinity,
      next!: Look
    for (const { look, score } of options.values()) {
      const overlaps = out.map((x) => x.ids.filter((id) => id !== pin && look.ids.includes(id)).length)
      const adjusted = score - 1.6 * overlaps.reduce((sum, n) => sum + n, 0) - Math.max(0, ...overlaps)
      if (adjusted > best) {
        best = adjusted
        next = look
      }
    }
    out.push(next)
    options.delete(keyFor(next))
  }
  return out
}
export function removePieces(data: Data, ids: string[]): Data {
  const keep = (look: Look) => !look.ids.some((x) => ids.includes(x))
  return {
    ...data,
    items: data.items.filter((p) => !ids.includes(p.id)),
    saved: data.saved.filter(keep),
    ratings: Object.fromEntries(
      Object.entries(data.ratings).filter(([k]) => keep({ ids: k.split('|') } as Look)),
    ),
    plan: Object.fromEntries(Object.entries(data.plan).filter(([, look]) => keep(look))),
  }
}
