import { highHeels, isBoot, isRainBoot, isWinterBoot, openShoes } from './footwear.ts'
export { highHeels, isBoot, isRainBoot, isWinterBoot, openShoes } from './footwear.ts'
import { knownFabric } from './fabric.ts'
import { withEnglishName } from './foreignWords.ts'
import { bundledTop as bundled } from './outfitBase.ts'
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
  if (!values.size) return () => 0
  // Learn color/material by role. Liking red shoes should have a larger
  // influence on the next shoe choice than on the color of a dress.
  const bias = (key: string) => Math.tanh((values.get(key) ?? 0) / 2)
  return (p: Piece) => 2 * bias(p.id) + tags(p).reduce((s, key) => s + 0.5 * bias(key), 0)
}

const rainLayer = /\b(?:rain ?coats?|rain ?jackets?|trench|shells?|waterproof|water[ -]resistant)\b/i
const winterLayer =
  /\b(?:puffers?(?! vest)|parkas?|(?:down|winter|ski|insulated|teddy)[ -](?:coats?|jackets?))\b/i
const tee = /\b(?:tee|t[ ‐‑-]?shirt)\b/i
export const warmCoat = (p: Piece) =>
  p.category === 'Outerwear' &&
  (winterLayer.test(p.name) ||
    (!p.materialEstimated &&
      /coat/i.test(p.name) &&
      /wool|cashmere/i.test(p.name + ' ' + knownFabric(p))))

export function heavyInHeat(p: Piece) {
  return (
    warmCoat(p) ||
    /sweater|jumper|cardigan|sweatshirt|hoodie|fleece|(?:turtle|polo|roll)[ -]?neck/i.test(p.name) ||
    (!p.materialEstimated && /wool|cashmere|fleece/i.test(p.name + ' ' + knownFabric(p))) ||
    (['Tops', 'Bottoms', 'Dresses', 'Outerwear'].includes(p.category) && /leather/i.test(knownFabric(p)))
  )
}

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
  // Avoid damaging delicate shoes when a practical alternative exists.
  if (wet && !p.materialEstimated && /suede|silk/i.test(description))
    return p.category === 'Shoes' ? -4 : -3
  if ((wet || temp < 12) && p.category === 'Shoes' && openShoes.test(p.name)) return -3
  if ((wet || temp < 7) && p.category === 'Shoes' && highHeels.test(p.name)) return -3
  if (temp < 12 && /shorts|tank top|crop top|sundress|summer dress|sleeveless|mini ?skirt/i.test(p.name))
    return -3
  if (temp < 7 || condition === 'Snowy') {
    if (
      tee.test(p.name) ||
      /\bpolo(?: shirt)?$|slip dress|(?:thin|sheer|summer) (?:dress|skirt)/i.test(p.name)
    )
      return -3
    if (!p.materialEstimated && /satin|silk|linen/i.test(description)) return -3
  }
  if (
    temp >= 16 &&
    (warmCoat(p) ||
      isWinterBoot(p) ||
      /beanie|mittens/i.test(p.name) ||
      (/wool|cashmere/i.test(description) && /scarf|scarves|gloves/i.test(p.name)))
  )
    return -3
  if (temp >= 25 && heavyInHeat(p)) return -3
  if (temp >= 32 && !wet && isBoot(p)) return -3
  // Still wearable on a warm day, but lighter clothes and shoes go first.
  if (temp >= 23 && heavyInHeat(p)) return -1
  if (temp >= 23 && !wet && isBoot(p)) return -0.5
  if (temp > 22 && p.category === 'Outerwear' && !(wet && rainLayer.test(p.name))) return -3
  if (condition === 'Rainy' && isRainBoot(p)) return 1
  if (
    p.category === 'Shoes' &&
    (temp <= 0 || condition === 'Snowy' || (condition === 'Rainy' && temp < 7))
  )
    return isBoot(p) ? 1 : 0
  if (p.category === 'Outerwear') {
    if (condition === 'Snowy' || temp <= 0 || (temp < 7 && !wet)) {
      if (warmCoat(p)) return 1
      // Any other coat is still warmer than a raincoat, a blazer or a short jacket.
      return /\b(?:over|pea)?coats?\b/i.test(p.name) && !rainLayer.test(p.name) ? 0.5 : 0
    }
    if (condition === 'Rainy') return rainLayer.test(p.name) ? 1 : 0
  }
  return 0
}

// A sporty label on its own says little about what someone wears to work.
// Use explicit exercise cues, leaving everyday leggings and sneakers alone.
function exerciseGear(p: Piece) {
  if (p.category !== 'Tops' && p.category !== 'Bottoms') return false
  return (
    /\b(?:sweat[ -]?pants|track[ -]?pants|joggers|running shorts|gym|workout|training|yoga|hoodie)\b/i.test(
      p.name,
    ) ||
    (p.style === 'Sporty' && /\bleggings\b/i.test(p.name))
  )
}
const preferDressier = (occasion: Occasion, style: Style) =>
  style !== 'Sporty' && style !== 'Streetwear' && ['Work', 'Evening', 'Date night'].includes(occasion)

function context(p: Piece, { occasion, weather }: Data, style: Style) {
  const isTee = p.category === 'Tops' && tee.test(p.name)
  const fits = isTee
    ? occasion === 'Everyday' || occasion === 'Travel'
    : occasionFocus[occasion].test(p.name)
  let points =
    (p.style === style && style !== 'Any style' ? 2 : 0) +
    (affinity[occasion].includes(p.style) ? 1 : 0) +
    (fits ? 1.4 : 0)
  // An evening dress can still win when little else is clean, but daytime
  // plans start with other clothes unless the shopper asks for an elegant look.
  if (p.category === 'Dresses' && p.style === 'Elegant' && style !== 'Elegant')
    if (occasion !== 'Evening' && occasion !== 'Date night') points -= 1.5
  if (occasion === 'Travel' && p.category === 'Shoes' && highHeels.test(p.name)) points -= 3
  if (occasion === 'Work' && isTee) points -= 1.5
  if (preferDressier(occasion, style)) {
    if (exerciseGear(p)) points -= 4
    if (p.category === 'Bottoms' && /\bshorts\b/i.test(p.name)) points -= 4
    if (occasion !== 'Work' && p.category === 'Bags' && /\b(?:backpack|rucksack)\b/i.test(p.name))
      points -= 4
  }
  if ((occasion === 'Evening' || occasion === 'Date night') && p.category === 'Outerwear')
    if (/puffer|parka|anorak|windbreaker|\b(?:down|ski)\b/i.test(p.name)) points -= 3
  if (weather.temp < 18 && p.category === 'Shoes' && openShoes.test(p.name)) points -= 3
  const wet = weather.condition === 'Rainy' || weather.condition === 'Snowy'
  if (p.category === 'Outerwear') {
    // Layering is optional, so avoid adding a coat to every mild-weather look.
    points -= weather.temp < 14 || wet ? 0 : weather.temp < 18 ? 1.5 : 2.5
    if (wet && rainLayer.test(p.name)) points += 3
    if (wet && /leather/i.test(knownFabric(p)) && !rainLayer.test(p.name)) points -= 2
    if (weather.temp < 7 && warmCoat(p)) points += 5
  }
  if (weather.temp < 12) {
    if (/sweater|cardigan|wool|cashmere|fleece|boots|hoodie/i.test(knownFabric(p) + ' ' + p.name))
      points += 2
    if (highHeels.test(p.name) || isTee || /satin/i.test(p.name)) points -= 2
  }
  // Skirts and dresses stay possible with tights, but covered legs come first.
  if (weather.temp < 7 && (p.category === 'Dresses' || /skirt/i.test(p.name)))
    points -= weather.temp <= 0 ? 4 : 2.5
  if (weather.temp >= 23 && (isTee || /linen|shorts|sandals/i.test(p.name + ' ' + knownFabric(p))))
    points += 1.5
  if (weather.temp >= 32 && /jeans|boots/i.test(p.name)) points -= 2
  if (weather.temp >= 20 && p.category === 'Tops' && heavyInHeat(p))
    points -= weather.temp >= 23 ? 3 : 1.5
  if (wet && isBoot(p) && !highHeels.test(p.name)) points += 4
  if (weather.condition === 'Snowy' && isWinterBoot(p)) points += 2
  if (weather.condition === 'Sunny' && /sunglasses/i.test(p.name)) points += 1
  return points
}

function traits(p: Piece) {
  const color = p.color.trim().toLowerCase()
  const exercise = exerciseGear(p)
  return {
    color,
    accent: /^(red|pink|purple|yellow|orange|green|lavender|mint|fuchsia|coral)$/.test(color),
    earth: /^(tan|beige|cream|brown|camel|olive|gold)$/.test(color),
    blue: /^(navy|blue|light blue|indigo|slate)$/.test(color),
    formal:
      (p.category === 'Shoes' && highHeels.test(p.name)) ||
      /silk|satin|blazer/i.test(p.name + ' ' + knownFabric(p)) ||
      p.style === 'Elegant',
    athletic: exercise || /\bleggings\b/i.test(p.name),
    exercise,
    trainers: p.category === 'Shoes' && /\b(?:sneakers|trainers|running shoes)\b/i.test(p.name),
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
  if ((a.exercise && b.trainers) || (b.exercise && a.trainers)) return 1
  if ((a.earth && b.earth) || (a.blue && b.blue)) return 0.2
  return 0
}

// Choosing one piece by hand starts from the ones that suit the rest of the outfit.
// Every piece stays in the list, and equal ones keep their order.
export function byFit(choices: Piece[], rest: Piece[], occasion: Occasion, weather?: Weather) {
  const setting = { occasion, weather: weather ?? { temp: 15, condition: 'Cloudy' } } as Data
  const others = rest.map((p) => traits(withEnglishName(p)))
  return choices
    .map((item) => {
      const p = withEnglishName(item)
      const own = traits(p)
      return {
        item,
        weather: weather ? weatherFit(p, weather, occasion) : 0,
        score: others.reduce((sum, o) => sum + harmony(own, o), context(p, setting, 'Any style')),
      }
    })
    .sort((a, b) => b.weather - a.weather || b.score - a.score)
    .map((o) => o.item)
}

// Options belong to a single request. All combinations sharing the same garment
// also share its repetition cost, without changing the saved Piece.
type Option = {
  item: Piece
  traits: Traits
  value: number
  weather: number
  repeat: number
  similar?: { repeat: number }
}
type Candidate = {
  parts: Option[]
  score: number
  weather: number
  core?: string
  preset?: Look
  starter?: boolean
}
export type Preset = { look: Look; bonus: number; starter: boolean }
const accessory = (p: Piece) => p.category === 'Bags' || p.category === 'Accessories'
const descending = (a: Candidate, b: Candidate) => b.weather - a.weather || b.score - a.score
const windowSize = 5
const beamWidth = 72
const roleLimit = 12

// Each category has at most roleLimit representatives. Compare only peers
// with the same shade, without serializing every vector or copying image URIs.
// An exact visual match can stand in for a second upload. A similar image,
// another color of the same basic or a recategorized photo stays distinct.
function imageOf(p: Piece) {
  if (p.visual?.some(Boolean)) return { kind: 'visual', value: p.visual }
  if (p.template) return { kind: 'basic', value: p.template }
  if (p.photo) return { kind: 'photo', value: p.photo }
}

type Identity = NonNullable<ReturnType<typeof imageOf>>
function sameImage(first: Identity, second: Identity) {
  if (first.kind !== second.kind) return false
  const a = first.value,
    b = second.value
  if (a === b) return true
  if (typeof a === 'string' || typeof b === 'string' || a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

function combination(parts: Option[]) {
  return parts
    .map((o) => o.item.id)
    .sort()
    .join('|')
}

// Two photos called "Black shirt" may show genuinely different shirts.
// Keep both available, but give other cuts and colors room in the search.
function variedChoices(choices: Option[]) {
  const first = new Map<string, Option>()
  const rest: Option[] = []
  for (const o of choices) {
    const p = o.item
    const key = [
      p.name.trim().toLowerCase(),
      o.traits.color,
      knownFabric(p),
      p.style,
      p.buttonFront,
    ].join('|')
    const peer = first.get(key)
    if (!peer) {
      first.set(key, o)
      continue
    }
    // Let the strongest example lead. Others can still appear in a small
    // wardrobe, where two black shirts may be the only available choices.
    peer.similar ??= { repeat: 0 }
    o.similar = peer.similar
    o.value -= 1
    rest.push(o)
  }
  return rest.length ? [...first.values(), ...rest] : choices
}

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
    options.set(p.id, { item: p, traits: traits(p), value, weather, repeat: 0 })
  }
  const representatives = new Map<Category, { color: string; image: Identity; item: Piece }[]>()
  function representative(item: Piece, register = false) {
    const image = imageOf(item)
    if (!image) return item
    const color = item.color.trim().toLowerCase()
    const peers = representatives.get(item.category)
    const copy = peers?.find((other) => other.color === color && sameImage(image, other.image))
    if (copy) return copy.item
    if (register) {
      const current = { color, image, item }
      if (peers) peers.push(current)
      else representatives.set(item.category, [current])
    }
    return item
  }
  const locked = [...fixed.values()].map(traits)
  const pool = (role: Category) => {
    const all = [...options.values()]
      .filter((o) => o.item.category === role && !bundled(o.item))
      .sort((a, b) => b.weather - a.weather || b.value - a.value)
    const suitable = all.filter((o) => o.weather >= 0)
    const available = suitable.length ? suitable : all
    // Account for the user's locks before the category limit. Otherwise a run
    // of high-scoring but clashing pieces can hide the only compatible option.
    // Keep an explicit lock, the most protective footwear or a sparse fallback.
    let choices = available
    if (role === 'Shoes' && !fixed.has(role)) {
      // Prioritize appropriate footwear over matching a pinned color.
      if (data.weather.condition === 'Snowy' || data.weather.temp <= 0) {
        const winter = choices.filter((o) => o.weather > 0 && isWinterBoot(o.item))
        if (winter.length) choices = winter
        else if (!suitable.length) {
          // A suede boot still needs a care warning. Don't replace it
          // with sandals or high heels just to avoid marking the suede.
          const covered = choices.filter(
            (o) => !openShoes.test(o.item.name) && !highHeels.test(o.item.name),
          )
          if (covered.length) choices = covered
        }
      }
      if (data.occasion === 'Travel') {
        const practical = choices.filter((o) => !highHeels.test(o.item.name))
        if (practical.length && practical[0].weather === choices[0].weather) choices = practical
      }
    }
    if (!fixed.has(role) && locked.length) {
      const compatible = choices.filter((o) => !locked.some((other) => harmony(o.traits, other) < 0))
      if (compatible.length && compatible[0].weather === choices[0].weather) choices = compatible
    }
    // Multiple copies of the same photo should never count as different looks.
    // The pinned copy already won when we filtered by role above.
    const distinct: Option[] = []
    for (const option of variedChoices(choices)) {
      const p = option.item
      if (representative(p, true) !== p) continue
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
  // The fresher duplicate may have won its slot. Carry the original's
  // recency across before ranking outfits, without merging the wear logs.
  for (const [id, stats] of wears) {
    const p = byId.get(id)
    if (!p || stats.gap > 2) continue
    const copy = representative(p)
    if (copy === p) continue
    const prior = wears.get(copy.id)
    if (prior && prior.latest >= stats.latest) continue
    options.get(copy.id)!.value += rotationBias(copy, stats) - rotationBias(copy, prior)
    wears.set(copy.id, stats)
  }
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
    return {
      parts: [...prev.parts, opt],
      score: prev.score + gain,
      weather: prev.weather + opt.weather,
      core: prev.core,
    }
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
    // Cache the shared identity before multiplying each base by its possible
    // bags and accessories. With every garment locked the extras still matter.
    for (const c of frontier)
      if (c.parts.some((o) => !required.has(o.item.id))) c.core = combination(c.parts)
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

  const eligible = presets.length
    ? new Set([...tops, ...bottoms, ...dresses, ...shoes, ...outer, ...bags, ...accessories, bundle])
    : undefined
  for (const { look, bonus, starter } of presets) {
    if (!locks.every((id) => look.ids.includes(id))) continue
    const pieces = look.ids.flatMap((id) => options.get(id) ?? [])
    if (pieces.length !== look.ids.length || pieces.some((o) => o.weather < 0 || !eligible?.has(o)))
      continue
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
    // Keep the sample combination but use live advice when conditions
    // warrant a caution the prewritten styling story can't anticipate.
    const { temp, condition } = data.weather
    const preset =
      temp < 7 || temp >= 32 || condition === 'Rainy' || condition === 'Snowy' ? undefined : look
    candidates.push({ ...candidate, preset, starter, score: candidate.score + bonus })
  }

  return selectPage(candidates, required, data, style, round, representative)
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

// A vote can change which copy of a garment is selected. Index the vote
// under the selected ID so a second upload cannot revive a rejected look.
function outfitFeedback(
  data: Data,
  required: ReadonlySet<string>,
  representative: (piece: Piece) => Piece,
) {
  const disliked = new Set<string>()
  const ratings = new Map<string, Map<string, number>>()
  const feedback = Object.entries(data.ratings)
  if (!feedback.length) return { disliked, ratings }
  const byId = new Map(data.items.map((p) => [p.id, p]))
  const aliases = new Map<string, Piece>()
  function resolve(id: string) {
    const p = byId.get(id)
    if (!p) return []
    if (!aliases.has(id)) aliases.set(id, representative(p))
    return aliases.get(id)!
  }
  for (const [key, rating] of feedback) {
    const ids = key.split('|')
    const pieces = ids.flatMap(resolve)
    if (pieces.length !== ids.length) continue
    const signature = outfitSignature(pieces, required)
    const current = pieces
      .map((p) => p.id)
      .sort()
      .join('|')
    const votes = ratings.get(signature) ?? new Map<string, number>()
    votes.set(current, data.ratings[current] ?? rating)
    ratings.set(signature, votes)
    if (rating < 0) disliked.add(signature)
  }
  return { disliked, ratings }
}

// A pair of earrings can finish an elegant outfit. A blouse or a dress
// should carry more weight when the shopper explicitly asks for that style.
function styleBonus(parts: Option[], style: Style) {
  if (style === 'Any style') return 0
  let bonus = 0
  for (const { item } of parts) {
    if (item.style !== style) continue
    if (!accessory(item) && item.category !== 'Shoes') return 6
    bonus = 2
  }
  return bonus
}

function selectPage(
  candidates: Candidate[],
  required: ReadonlySet<string>,
  data: Data,
  style: Style,
  round: number,
  representative: (piece: Piece) => Piece,
) {
  const { disliked, ratings } = outfitFeedback(data, required, representative)
  const saved = new Set(
    data.saved.filter((l) => l.occasion === data.occasion).map((l) => [...l.ids].sort().join('|')),
  )
  const matches = candidates.map((c) => {
    const signature =
      c.core ??
      outfitSignature(
        c.parts.map((o) => o.item),
        required,
      )
    const key = saved.size || ratings.has(signature) ? combination(c.parts) : ''
    const rating = ratings.get(signature)?.get(key) ?? 0
    const score = c.score + (rating > 0 ? 2 : 0) + styleBonus(c.parts, style)
    const exercise = c.parts.some((o) => o.traits.exercise)
    const intentional = exercise && (rating > 0 || saved.has(key))
    return {
      parts: c.parts,
      weather: c.weather,
      starter: c.starter,
      preset: c.preset,
      score,
      signature,
      rating,
      exercise: exercise && !intentional,
      intentional,
    }
  })
  // Do not surface a rejected look wearing a different bag. For sparse
  // wardrobes we still show an alternative with the same base if needed.
  const allowed = matches.filter((c) => c.rating > 0 || !disliked.has(c.signature))
  const fresh = allowed.length ? allowed : matches.filter((c) => c.rating >= 0)
  // Check across silhouettes too. The only dress may be silk in cold rain
  // while a sweater and trousers are available.
  const pool = fresh.length ? fresh : matches
  const bestWeather = pool.reduce((best, c) => Math.max(best, c.weather), -Infinity)
  const suitable = pool.filter((c) => c.weather === bestWeather)
  // Avoid mixing exercise gear with dress pieces just to fill a page.
  // Explicit combinations, locks and wardrobes without another option win.
  const coordinated = suitable.filter(
    (c) => !c.exercise || !c.parts.some((o) => o.traits.formal && !accessory(o.item)),
  )
  let shortlist = coordinated.length ? coordinated : suitable
  // Keep variety in small closets. Only set aside the remaining exercise
  // outfits if we have an entire page of different bases for this occasion.
  if (preferDressier(data.occasion, style)) {
    const alternatives = shortlist.filter((c) => !c.exercise)
    if (new Set(alternatives.map((c) => c.signature)).size >= windowSize) shortlist = alternatives
  }
  if (!shortlist.length) return []
  const floor = shortlist.reduce((best, c) => Math.max(best, c.score), -Infinity) - 8
  // An unusual pairing the shopper saved for this occasion or liked can
  // stay in the rotation, even if the usual exercise penalties add up.
  for (const c of shortlist) if (c.intentional) c.score = Math.max(c.score, floor)
  shortlist.sort(descending)

  // Maximum marginal relevance balances a strong match against the pieces
  // already selected. Repeated accessories have less cost than repeated clothes.
  const used = new Set<string>()
  const deck: Candidate[] = []
  const intro = shortlist.findIndex((c) => c.starter)
  if (intro > 0) shortlist.unshift(...shortlist.splice(intro, 1))
  // Today and most planned days ask only for the first page. Later picks
  // cannot change an earlier winner. If a wardrobe runs out before the
  // requested page is full, the rotation below has its exact size.
  if (!Number.isSafeInteger(round) || round < 0) round = 0
  const limit = windowSize * Math.min(4, round + 1)
  while (deck.length < limit) {
    let best = -Infinity,
      next: (typeof shortlist)[number] | undefined
    for (const c of shortlist) {
      if (used.has(c.signature)) continue
      if (c.starter) {
        next = c
        break
      }
      if (c.score < floor && (next || deck.length >= windowSize)) break
      // The list is sorted and repetition can only lower a score.
      if (c.score <= best) break
      let overlap = 0
      for (const o of c.parts) overlap += o.repeat + (o.similar?.repeat ?? 0)
      const score = c.score - overlap
      if (score > best) {
        best = score
        next = c
      }
    }
    if (!next) break
    for (const o of next.parts) {
      if (required.has(o.item.id)) continue
      const cost = accessory(o.item) ? 0.55 : 1.8
      // Share most of the cost with identically described pieces. Reusing
      // the actual garment is still a little less desirable than a new one.
      if (o.similar) o.similar.repeat += cost * 0.75
      o.repeat += o.similar ? cost * 0.25 : cost
    }
    used.add(next.signature)
    deck.push(next)
  }
  if (!round) return deck
  // Deal full pages before reusing outfits. For a small wardrobe each
  // possible lead is shown once before any lead repeats.
  const size = deck.length
  const starts: number[] = []
  for (let offset = 0; offset < windowSize; offset++)
    for (let i = offset; i < size; i += windowSize) starts.push(i)
  const start = starts[round % size]
  return Array.from({ length: Math.min(size, windowSize) }, (_, i) => deck[(start + i) % size])
}
