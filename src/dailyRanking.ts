import { knownFabric } from './fabric.ts'
import { wearStats, rotationBias } from './wear.ts'
import type { Category, Data, Look, Occasion, Piece, Style, Weather } from './stylist.ts'

const affinity: Record<Occasion, Style[]> = {
  Everyday: ['Casual', 'Minimal', 'Classic'],
  Weekend: ['Casual', 'Streetwear', 'Sporty'],
  Work: ['Classic', 'Minimal', 'Elegant'],
  'Date night': ['Elegant', 'Classic', 'Minimal'],
  Evening: ['Elegant', 'Minimal'],
  Travel: ['Sporty', 'Casual', 'Streetwear'],
}
const occasionFocus: Record<Occasion, RegExp> = {
  Everyday: /jeans|tee\b|t-shirt|sneakers|cardigan/i,
  Weekend: /jeans|sneakers|sweater|tote|hoodie/i,
  Work: /blazer|trousers|oxford|button-down|blouse|loafers|^shirt\b|\sshirt\b/i,
  'Date night': /dress|skirt|heels|hoops|blouse/i,
  Evening: /dress|heels|skirt|satin|clutch|hoops/i,
  Travel: /sneakers|flats|tee\b|t-shirt|cardigan|backpack|tote/i,
}

// A stable tie breaker changes the order of close matches from day to day.
// The same inputs yield the same sequence even if the user reopens Today.
function noise(seed: string) {
  let hash = 2166136261
  for (let i = 0; i < seed.length; i++) hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619)
  return (hash >>> 0) / 4294967296
}

function taste(data: Data, available: Map<string, Piece>) {
  const values = new Map<string, number>()
  const tags = (p: Piece) =>
    [p.style, p.color.trim().toLowerCase(), knownFabric(p).trim().toLowerCase()]
      .map((v, i) => v && [p.category, i, v].join('|'))
      .filter(Boolean)
  const add = (name: string, value: number) => values.set(name, (values.get(name) ?? 0) + value)
  function learn(ids: string[], weight: number) {
    for (const id of ids) {
      const item = available.get(id)
      if (!item) continue
      add(id, weight)
      for (const key of tags(item)) add(key, weight)
    }
  }
  for (const saved of data.saved) learn(saved.ids, 0.6)
  for (const [ids, rating] of Object.entries(data.ratings)) learn(ids.split('|'), rating)
  // Learn color/material by role. Liking red shoes should have a larger
  // influence on the next shoe choice than on the color of a dress.
  const bias = (key: string) => Math.tanh((values.get(key) ?? 0) / 2)
  return (p: Piece) => 2 * bias(p.id) + tags(p).reduce((s, key) => s + 0.5 * bias(key), 0)
}

const rainLayer = /\b(?:rain ?coats?|rain ?jackets?|trench|shells?|waterproof|water[ -]resistant)\b/i
const winterLayer = /\b(?:puffers?|parkas?|(?:down|winter|ski) (?:coats?|jackets?))\b/i
const boots = /\b(?:(?:snow|rain)?boots?|booties)\b/i
const winterBoots = /\b(?:snow|winter) ?boots?\b/i
const openShoes = /\b(?:sandals?|slippers?|slides?|flip[ -]?flops?|open[ -]?toed?)\b/i
const warmCoat = (p: Piece) =>
  winterLayer.test(p.name) ||
  (/coat/i.test(p.name) && /wool|cashmere/i.test(p.name + ' ' + knownFabric(p)))

// Only shoes and an outer layer can earn a point. Together they cannot
// offset an incompatible garment, but a sparse wardrobe still has a fallback.
export function weatherFit(p: Piece, { temp, condition }: Weather, occasion: Occasion) {
  const wet = condition === 'Rainy' || condition === 'Snowy'
  const description = p.name + ' ' + knownFabric(p)
  if (
    /sunglasses/i.test(p.name) &&
    (wet || condition === 'Cloudy' || occasion === 'Evening' || occasion === 'Date night')
  )
    return -3
  // When every shoe is a compromise, avoid damaging delicate materials first.
  if (wet && /suede|silk/i.test(description)) return p.category === 'Shoes' ? -4 : -3
  if ((wet || temp < 12) && p.category === 'Shoes' && openShoes.test(p.name)) return -3
  if (temp < 12 && /shorts|tank top|crop top|sundress|sleeveless|mini ?skirt/i.test(p.name)) return -3
  if (temp < 7 && /heels|tee\b|\bt[ ‐‑-]?shirt|satin|silk|linen|slip dress/i.test(description)) return -3
  if (
    temp >= 16 &&
    (warmCoat(p) ||
      winterBoots.test(p.name) ||
      /beanie|mittens/i.test(p.name) ||
      (/wool|cashmere/i.test(description) && /scarf|scarves|gloves/i.test(p.name)))
  )
    return -3
  if (temp >= 25 && /wool|cashmere|fleece|sweater|jumper|cardigan|sweatshirt|hoodie/i.test(description))
    return -3
  if (temp > 22 && p.category === 'Outerwear' && !(wet && rainLayer.test(p.name))) return -3
  if (
    p.category === 'Shoes' &&
    (temp <= 0 || condition === 'Snowy' || (condition === 'Rainy' && temp < 7))
  )
    return boots.test(p.name) ? 1 : 0
  if (p.category === 'Outerwear') {
    if (condition === 'Snowy' || temp <= 0) return warmCoat(p) ? 1 : 0
    if (condition === 'Rainy') return rainLayer.test(p.name) ? 1 : 0
  }
  return 0
}

function context(p: Piece, { occasion, weather }: Data, style: Style) {
  let points =
    (p.style === style && style !== 'Any style' ? 2 : 0) +
    (affinity[occasion].includes(p.style) ? 1 : 0) +
    (occasionFocus[occasion].test(p.name) ? 1.4 : 0)
  if (occasion === 'Travel' && /heels/i.test(p.name)) points -= 3
  if (occasion === 'Work' && /tee\b|t-shirt/i.test(p.name)) points -= 1.5
  if (['Work', 'Evening'].includes(occasion) && /sweatpants|running shorts|hoodie/i.test(p.name))
    points -= 4
  const wet = weather.condition === 'Rainy' || weather.condition === 'Snowy'
  if (p.category === 'Outerwear') {
    // Layering is optional, so avoid adding a coat to every mild-weather look.
    points -= weather.temp < 14 || wet ? 0 : weather.temp < 18 ? 1.5 : 2.5
    if (wet && rainLayer.test(p.name)) points += 3
    if (weather.temp < 7 && warmCoat(p)) points += 5
  }
  if (weather.temp < 12) {
    if (/sweater|cardigan|wool|cashmere|fleece|boots|hoodie/i.test(knownFabric(p) + ' ' + p.name))
      points += 2
    if (/heels|tee\b|t-shirt|satin/i.test(p.name)) points -= 2
  }
  if (weather.temp >= 23 && /tee\b|t-shirt|linen|shorts|sandals/i.test(p.name + ' ' + knownFabric(p)))
    points += 1.5
  if (wet && p.category === 'Shoes' && boots.test(p.name)) points += 4
  if (weather.condition === 'Snowy' && winterBoots.test(p.name)) points += 2
  if (weather.condition === 'Sunny' && /sunglasses/i.test(p.name)) points += 1
  return points
}

function traits(p: Piece) {
  const color = p.color.trim().toLowerCase()
  return {
    color,
    accent: /^(red|pink|purple|yellow|orange|green|lavender|mint|fuchsia|coral)$/.test(color),
    earth: /^(tan|beige|cream|brown|camel|olive|gold)$/.test(color),
    blue: /^(navy|blue|light blue|indigo|slate)$/.test(color),
    formal: /heels|silk|satin|blazer/i.test(p.name + ' ' + knownFabric(p)) || p.style === 'Elegant',
    athletic: /sweatpants|leggings|track pants|gym|running shorts/i.test(p.name),
    thick: /sweater|cardigan|jumper|hoodie|sweatshirt/i.test(p.name),
    fitted: /blazer|fitted jacket/i.test(p.name),
  }
}

type Traits = ReturnType<typeof traits>
function harmony(a: Traits, b: Traits) {
  if ((a.formal && b.athletic) || (b.formal && a.athletic)) return -6
  if ((a.thick && b.fitted) || (b.thick && a.fitted)) return -4
  if (a.color && a.color === b.color) return a.accent ? 0.65 : 0.25
  if (a.accent && b.accent) return -4
  if ((a.earth && b.earth) || (a.blue && b.blue)) return 0.2
  return 0
}

type Option = { item: Piece; traits: Traits; value: number; weather: number }
type Candidate = { parts: Option[]; score: number; weather: number; preset?: Look; starter?: boolean }
export type Preset = { look: Look; bonus: number; starter: boolean }
const bundled = (p: Piece) => p.id === 'suede' && !p.photo && !p.template
const accessory = (p: Piece) => p.category === 'Bags' || p.category === 'Accessories'
const descending = (a: Candidate, b: Candidate) => b.weather - a.weather || b.score - a.score
const windowSize = 5
const beamWidth = 72
const roleLimit = 12

// On a large wardrobe we keep only the best partial sets after each role.
// This bounds the search by roles × beamWidth × roleLimit rather than
// multiplying the sizes of every category. A fixed garment bypasses the cap.
export function dailyPicks(
  items: Piece[],
  data: Data,
  style: Style,
  required: ReadonlySet<string>,
  day: string,
  round: number,
  presets: Preset[],
) {
  const byId = new Map(items.map((p) => [p.id, p]))
  const fixed = new Map<Category, Piece>()
  const locks = [...required]
  for (const id of locks) {
    const p = byId.get(id)
    if (!p || fixed.has(p.category)) return []
    fixed.set(p.category, p)
  }
  const prefer = taste(data, byId)
  const wears = wearStats(data.worn, day)
  const options = new Map<string, Option>()
  for (const p of byId.values()) {
    if (fixed.has(p.category) && fixed.get(p.category) !== p) continue
    const weather = weatherFit(p, data.weather, data.occasion)
    const value =
      context(p, data, style) + prefer(p) + rotationBias(p, wears.get(p.id)) + noise(day + p.id) * 0.75
    options.set(p.id, { item: p, traits: traits(p), value, weather })
  }
  const pool = (role: Category) => {
    const all = [...options.values()]
      .filter((o) => o.item.category === role && !bundled(o.item))
      .sort((a, b) => b.weather - a.weather || b.value - a.value)
    const suitable = all.filter((o) => o.weather >= 0)
    // Multiple copies of the same photo should never count as different looks.
    // The pinned copy already won when we filtered by role above.
    const distinct: Option[] = []
    const seen = new Set<string>()
    for (const option of suitable.length ? suitable : all) {
      const p = option.item
      const visual = p.visual?.length ? p.visual.join(',') : p.template || p.photo
      if (visual) {
        const key = option.traits.color + '|' + visual
        if (seen.has(key)) continue
        seen.add(key)
      }
      distinct.push(option)
      if (distinct.length === roleLimit) break
    }
    return distinct
  }
  const tops = pool('Tops'),
    bottoms = pool('Bottoms'),
    dresses = pool('Dresses')
  const shoes = pool('Shoes')
  const outer = pool('Outerwear')
  const bags = pool('Bags'),
    accessories = pool('Accessories')
  const bundle = options.get('suede')
  const needsLayer = data.weather.temp < 14 || ['Rainy', 'Snowy'].includes(data.weather.condition)
  function layerOptions() {
    if (fixed.has('Outerwear')) return outer
    if (!outer.length || outer[0].weather < 0) return [undefined]
    return needsLayer ? outer : [undefined, ...outer]
  }
  function extras(role: Category, list: Option[], bare: boolean) {
    if (fixed.has(role) || bare || !list.length) return list
    return list[0].weather < 0 ? [] : [undefined, ...list]
  }

  function extend(prev: Candidate, opt: Option, scale = 1): Candidate {
    let gain = (opt.value - (opt.weather < 0 ? 5 : 0)) * scale
    for (const prior of prev.parts) gain += harmony(opt.traits, prior.traits)
    return { parts: [...prev.parts, opt], score: prev.score + gain, weather: prev.weather + opt.weather }
  }
  const empty: Candidate = { parts: [], score: 0, weather: 0 }
  const candidates: Candidate[] = []
  function search(base: Option[][], integrated = false) {
    const slots = [...base, shoes].filter((pool) => pool.length)
    const bare = !slots.length && !outer.length
    let frontier = [empty]
    function expand(choices: (Option | undefined)[], scale: number, finishes = false) {
      if (!choices.length) return
      frontier = frontier.flatMap((c) => {
        const options = choices.map((o) => (o ? extend(c, o, scale) : c))
        // Preserve the best bases. Otherwise one set of clothes with many
        // alternative bags can occupy the entire beam.
        if (!finishes || bare || c.parts.every((o) => required.has(o.item.id))) return options
        return options.sort(descending).slice(0, 3)
      })
      if (!finishes || bare) frontier = frontier.sort(descending).slice(0, beamWidth)
    }
    // Normalize dresses and separates so a third mandatory slot doesn't
    // mechanically beat a two-piece outfit with a dress.
    for (const slot of slots) expand(slot, 3 / slots.length)
    if (!integrated) expand(slots.length ? layerOptions() : outer, 1)
    expand(extras('Bags', bags, bare), 0.45, true)
    expand(extras('Accessories', accessories, bare), 0.45, true)
    for (const candidate of frontier) {
      if (candidate.parts.length && locks.every((id) => candidate.parts.some((o) => o.item.id === id)))
        candidates.push(candidate)
    }
  }

  const mustBundle = fixed.has('Outerwear') && bundled(fixed.get('Outerwear')!)
  const canDress = dresses.length && !fixed.has('Tops') && !fixed.has('Bottoms') && !mustBundle
  const useBundle =
    bundle &&
    bundled(bundle.item) &&
    !fixed.has('Tops') &&
    !fixed.has('Dresses') &&
    (bundle.weather >= 0 || mustBundle || (!tops.length && !canDress))
  if (canDress) search([dresses])
  if (
    !fixed.has('Dresses') &&
    !mustBundle &&
    ((tops.length && bottoms.length) || (!canDress && !(useBundle && bottoms.length)))
  )
    search([tops, bottoms])
  if (useBundle && (bottoms.length || mustBundle || (!canDress && !tops.length)))
    search([[bundle], bottoms], true)

  for (const { look, bonus, starter } of presets) {
    if (!locks.every((id) => look.ids.includes(id))) continue
    const pieces = look.ids.flatMap((id) => options.get(id) ?? [])
    if (pieces.length !== look.ids.length || pieces.some((o) => o.weather < 0)) continue
    if (needsLayer && outer.length && !pieces.some((o) => o.item.category === 'Outerwear')) continue
    const count = pieces.filter(
      (o) => !accessory(o.item) && (o.item.category !== 'Outerwear' || bundled(o.item)),
    ).length
    const candidate = pieces.reduce(
      (c, o) =>
        extend(
          c,
          o,
          accessory(o.item) ? 0.45 : o.item.category === 'Outerwear' && !bundled(o.item) ? 1 : 3 / count,
        ),
      empty,
    )
    candidates.push({ ...candidate, preset: look, starter, score: candidate.score + bonus })
  }

  return selectPage(candidates, required, data, style, round)
}

// When the whole base outfit is locked, changing a bag or accessory can be
// the only available variation. Otherwise require a new garment or shoes.
export function outfitSignature(pieces: Piece[], required: ReadonlySet<string>): string {
  const core = pieces.filter((p) => !accessory(p))
  const selected = core.every((p) => required.has(p.id)) ? pieces : core
  return selected
    .map((p) => p.id)
    .sort()
    .join('|')
}

function selectPage(
  candidates: Candidate[],
  required: ReadonlySet<string>,
  data: Data,
  style: Style,
  round: number,
) {
  const disliked = new Set<string>()
  const byId = new Map(data.items.map((p) => [p.id, p]))
  for (const [key, rating] of Object.entries(data.ratings)) {
    if (rating >= 0) continue
    const pieces = key.split('|').flatMap((id) => byId.get(id) ?? [])
    disliked.add(outfitSignature(pieces, required))
  }
  const matches = candidates.map((c) => {
    const pieces = c.parts.map((o) => o.item)
    const key = pieces
      .map((p) => p.id)
      .sort()
      .join('|')
    const signature = outfitSignature(pieces, required)
    const rating = data.ratings[key] ?? 0
    const requested = style !== 'Any style' && pieces.some((p) => p.style === style)
    const score = c.score + (rating > 0 ? 2 : 0) + (requested ? 4 : 0)
    return { ...c, score, signature, rating }
  })
  // Do not surface a rejected look wearing a different bag. For sparse
  // wardrobes we still show an alternative with the same base if needed.
  const allowed = matches.filter((c) => c.rating > 0 || !disliked.has(c.signature))
  const fresh = allowed.length ? allowed : matches.filter((c) => c.rating >= 0)
  // Check across silhouettes too. The only dress may be silk in cold rain
  // while a sweater and trousers are available.
  const pool = fresh.length ? fresh : matches
  const bestWeather = pool.reduce((best, c) => Math.max(best, c.weather), -Infinity)
  const shortlist = pool.filter((c) => c.weather === bestWeather).sort(descending)
  if (!shortlist.length) return []

  // Maximum marginal relevance balances a strong match against the pieces
  // already selected. Repeated accessories have less cost than repeated clothes.
  const wear = new Map<string, number>()
  const used = new Set<string>()
  const deck: Candidate[] = []
  const floor = shortlist[0].score - 8
  const intro = shortlist.findIndex((c) => c.starter)
  if (intro > 0) shortlist.unshift(...shortlist.splice(intro, 1))
  while (deck.length < windowSize * 4) {
    let best = -Infinity,
      next: (typeof shortlist)[number] | undefined
    for (const c of shortlist) {
      if (used.has(c.signature)) continue
      if (c.starter) {
        next = c
        break
      }
      if (c.score < floor && (next || deck.length >= windowSize)) break
      const overlap = c.parts.reduce((sum, o) => sum + (wear.get(o.item.id) ?? 0), 0)
      const score = c.score - overlap
      if (score > best) {
        best = score
        next = c
      }
    }
    if (!next) break
    for (const { item } of next.parts) {
      if (!required.has(item.id))
        wear.set(item.id, (wear.get(item.id) ?? 0) + (accessory(item) ? 0.55 : 1.8))
    }
    used.add(next.signature)
    deck.push(next)
  }
  // Deal full pages before reusing outfits. For a small wardrobe each
  // possible lead is shown once before any lead repeats.
  const size = deck.length
  const starts: number[] = []
  for (let offset = 0; offset < windowSize; offset++)
    for (let i = offset; i < size; i += windowSize) starts.push(i)
  const start = starts[round % size]
  return Array.from({ length: Math.min(size, windowSize) }, (_, i) => deck[(start + i) % size])
}
