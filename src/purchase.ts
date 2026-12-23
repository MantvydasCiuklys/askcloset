import { shoeDifference, shoeCheck } from './footwear.ts'
import { withEnglishName } from './foreignWords.ts'
import { hasOutfitBase, bundledTop, completeOutfit } from './outfitBase.ts'
import { knownFabric } from './fabric.ts'
import { wearStats } from './wear.ts'
import { features, namedPattern, shadeShift, visualMatch } from './appearance.ts'
import { weatherFit } from './dailyRanking.ts'
import {
  freshData,
  hasButtons,
  occasions,
  wardrobeGap,
  type Data,
  type Look,
  type Piece,
  type Category,
  type Occasion,
  type Style,
  type Weather,
} from './stylist.ts'

export const examples: Piece[] = [
  {
    id: 'cherry',
    name: 'Cherry red cardigan',
    style: 'Casual',
    material: 'Wool',
    category: 'Tops',
    color: 'Red',
  },
  {
    id: 'bomber',
    name: 'Leather bomber jacket',
    style: 'Streetwear',
    material: 'Leather',
    category: 'Outerwear',
    color: 'Brown',
  },
  {
    id: 'olive',
    name: 'Olive shoulder bag',
    style: 'Casual',
    material: 'Suede',
    category: 'Bags',
    color: 'Olive',
  },
  {
    id: 'boots',
    name: 'Black ankle boots',
    style: 'Classic',
    material: 'Leather',
    category: 'Shoes',
    color: 'Black',
  },
]
type Relation = { piece: Piece; score: number; reason: string }
type Comparison = Relation & { visual: number; comparable: boolean; back?: boolean }
export type Idea = { occasion: Occasion; items: Piece[]; tip: string }
export type Coverage = {
  complete: number
  covered: number
  uncovered: number
  rows: { idea: Idea; alternatives: Piece[]; complete: boolean }[]
}
export type Focus = 'color' | 'feature' | 'both'
export type Decision = {
  verdict: 'Great addition' | 'Think twice' | 'Probably skip' | 'Need more information'
  headline: string
  explanation: string
  alternative?: Piece
  // A functional swap that misses a detail the shopper selected.
  fallbackSwap?: boolean
  covered: number
  options: { id: Focus; label: string }[]
}
const equal = (a: string, b: string) => !!a.trim() && a.toLowerCase().trim() === b.toLowerCase().trim()
const usableColor = (color: string) =>
  !!color && !/^(?:multi[ -]?(?:colou?r(?:ed)?)?|mixed|unknown)$/i.test(color)
function shade(color: string) {
  const label = color.trim().toLowerCase()
  if (!usableColor(label)) return ''
  if (!/[-‐‑–—\s]|grey/.test(label)) return label
  const canonical = label.replace(/[-‐‑–—\s]+/g, ' ').replace(/\bgrey\b/g, 'gray')
  if (canonical === 'navy blue') return 'navy'
  if (canonical === 'olive green') return 'olive'
  return canonical
}
export function sameColor(a: Piece, b: Piece) {
  const first = shade(a.color)
  return !!first && first === shade(b.color)
}

// Match within the confirmed category. “Bootcut jeans”, “shirt dress” and
// “Oxford shoes” each contain a word that can point to another garment.
const kindNames: Record<Category, RegExp[]> = {
  Tops: [
    /\b(cardigans?|cardis?)\b/,
    /\b(sweaters?|jumpers?|pullovers?|knitwear|turtlenecks?)\b/,
    /\b(t[- ]?shirts?|tee[- ]?shirts?|tees?)\b/,
    /\b(tank(?: tops?)?|camisoles?|camis?)\b/,
    /\bpolo(?: shirts?)?\b/,
    /\b(blouses?|button[ -](?:down|up)|oxford|shirts?)\b/,
    /\bcrop tops?\b/,
    /\b(hoodies?|sweatshirts?)\b/,
  ],
  Outerwear: [
    /puffer(?! vest)|parka|\b(winter|down|ski|insulated|teddy) (coat|jacket)/,
    /blazer|suit jacket|sport coat/,
    /trench|coat/,
    /jacket|bomber|windbreaker|anorak/,
    /\b(vests?|gilets?)\b/,
  ],
  Bottoms: [
    /shorts|bermudas|skort/,
    /\bjeans?\b/,
    /sweatpants|track ?pants|joggers/,
    /leggings/,
    /pants|trousers|chinos|slacks/,
    /skirt/,
  ],
  Shoes: [
    /sneaker|trainer|running shoes/,
    /boot|wellies|wellingtons?/,
    /loafer/,
    /sandal|flip[- ]?flop|slides/,
    /heels?|slingback|pumps|stiletto/,
    /\bflats?\b/,
    /oxford|brogue|derby/,
  ],
  Bags: [
    /tote|shopper/,
    /backpack|rucksack/,
    /hand ?bag|shoulder bag|crescent bag|cross[- ]?body|purse/,
    /clutch/,
  ],
  Dresses: [/jumpsuit|romper/, /dress|gown/],
  Accessories: [
    /sunglasses/,
    /earring|\bhoops?\b/,
    /necklace/,
    /scarf/,
    /\b(?:hats?|caps?|beanies?)\b/,
    /\bwatch\b/,
    /\bbelt\b/,
    /\b(bracelets?|bangles?)\b/,
    /\brings?\b/,
  ],
}
// Renaming a basic to a nickname should not hide its selected garment type.
// An explicit change of type or category always takes priority.
const originals = new Map([...freshData().items, ...examples].map((p) => [p.id, p]))
function kind(p: Piece) {
  const name = withEnglishName(p)
    .name.toLowerCase()
    .replace(/[‐‑–—]/g, '-')
  const patterns = kindNames[p.category]
  const named = patterns.findIndex((r) => r.test(name))
  if (named >= 0 || !p.template || !name.trim()) return named
  const source = originals.get(p.template)
  return source?.category === p.category
    ? patterns.findIndex((r) => r.test(source.name.toLowerCase()))
    : -1
}
export function sameType(a: Piece, b: Piece) {
  const first = kind(a)
  return a.category === b.category && first >= 0 && first === kind(b)
}
// Two clearly named garments can share one illustration, like a hoodie and a sweater.
export function differentType(a: Piece, b: Piece) {
  const first = kind(a)
  const second = kind(b)
  return a.category !== b.category || (first >= 0 && second >= 0 && first !== second)
}
export function sameTypeAndColor(a: Piece, b: Piece) {
  return sameColor(a, b) && sameType(a, b) && !shoeDifference(a, b)
}
const illustrated = (p: Piece) => !!p.template && !p.photo

// Even very similar image features can miss a hem, sleeve or print change.
const hem = [/\bmini\b|miniskirt/, /\bmidi\b/, /\bmaxi\b|floor length/]
const sleeve = [/\bsleeveless\b/, /\bshort sleeve[sd]?\b/, /\blong sleeve[sd]?\b/]
const shape: Partial<Record<Category, RegExp[][]>> = {
  Tops: [sleeve, [/\bcrop(ped)?\b/, /\blongline\b/]],
  Bottoms: [
    hem,
    [/\b(skinny|slim)\b/, /\bwide leg|\bbaggy\b/, /\bstraight\b/, /\b(boot ?cut|flared?)\b/],
  ],
  Dresses: [hem, sleeve],
  Shoes: [[/\bankle\b/, /\bknee high\b/, /\b(over the knee|thigh high)\b/]],
}
function detailDifference(a: Piece, b: Piece) {
  if (a.category !== b.category) return
  const footwear = shoeDifference(a, b)
  if (footwear) return footwear
  const first = namedPattern(a)
  const second = first && namedPattern(b)
  if (second && first !== second) return 'print'
  const cuts = shape[a.category]
  if (!cuts) return
  const left = a.name.toLowerCase().replace(/[-‐‑–—]/g, ' ')
  const right = b.name.toLowerCase().replace(/[-‐‑–—]/g, ' ')
  function conflict(labels: RegExp[]) {
    const cut = labels.find((label) => label.test(left))
    return cut && !cut.test(right) && labels.some((label) => label.test(right))
  }
  if (cuts.some(conflict)) return 'cut'
}

// Clothes that could stand in for each other, as far as their labels tell.
export function alike(a: Piece, b: Piece) {
  const first = knownFabric(a)
  const second = knownFabric(b)
  return sameTypeAndColor(a, b) && !detailDifference(a, b) && !(first && second && !equal(first, second))
}

export function similarTo(candidate: Piece, wardrobe: Piece[]): Comparison[] {
  const candidateKind = kind(candidate)
  const pattern = namedPattern(candidate)
  const featureCount = features(candidate)?.length
  const knit = /\b(cardigan|sweater|jumper|pullover)\b/i
  return wardrobe
    .flatMap((piece) => {
      const { similarity: sim, detailed, back } = visualMatch(candidate, piece)
      if (piece.category !== candidate.category && sim < (detailed ? 0.91 : 0.98)) return []
      const color = sameColor(candidate, piece),
        material = equal(knownFabric(candidate), knownFabric(piece))
      const pieceKind = kind(piece)
      const typed = candidateKind >= 0 && pieceKind >= 0
      const type = typed && piece.category === candidate.category && candidateKind === pieceKind
      const sameName = equal(candidate.name, piece.name)
      const sameKnitColor =
        color && candidate.category === 'Tops' && knit.test(candidate.name) && knit.test(piece.name)
      // The texture and palette of two products can dominate the CLIP score.
      // Show a strong visual resemblance for review, but don't treat a sneaker
      // as a substitute for a boot just because both are black leather.
      const differentRole = piece.category !== candidate.category || (typed && !type && !sameKnitColor)
      if (!(
        sim >= 0.9 ||
        type ||
        sameKnitColor ||
        sameName ||
        (!differentRole &&
          ((color && (sim >= 0.85 || (material && (!sim || sim >= 0.8)))) || (sim >= 0.88 && material)))
      ))
        return []
      const mismatch = detailDifference(candidate, piece)
      const sharedPrint = pattern && pattern !== 'plain' && namedPattern(piece) === pattern
      let reason = 'Same name'
      if (type && mismatch) reason = 'Same type, different ' + mismatch
      else if (back && sim >= 0.92) reason = 'Similar back view'
      else if (sim >= 0.98) reason = 'Very close visual match'
      else if (differentRole) reason = 'Similar appearance, different type'
      else if (type && color) reason = 'Same type and color'
      else if (type && sharedPrint) reason = 'Same type, similar print'
      else if (type)
        reason =
          usableColor(candidate.color.trim()) && usableColor(piece.color.trim())
            ? 'Same type, different color'
            : 'Same type'
      else if (sameKnitColor) reason = 'Knitwear in the same color'
      else if (color && material) reason = 'Same color and fabric'
      else if (color) reason = sim >= 0.85 ? 'Similar color and cut' : 'Same color'
      else if (sim >= 0.88) reason = material ? 'Similar shape and fabric' : 'Similar shape'
      const compared = detailed || (featureCount && featureCount === features(piece)?.length)
      const corroborated = compared
        ? sim >= 0.8
        : color ||
          material ||
          sharedPrint ||
          (!illustrated(piece) &&
            !illustrated(candidate) &&
            piece.style !== 'Any style' &&
            piece.style === candidate.style) ||
          (hasButtons(candidate) && hasButtons(piece))
      const comparable =
        !differentRole &&
        !mismatch &&
        !piece.tagSuggestion &&
        !candidate.tagSuggestion &&
        ((corroborated && (type || sameKnitColor)) ||
          sim >= 0.9 ||
          (sim >= 0.85 && color) ||
          (sim >= 0.88 && material))
      // Actual near-duplicates and verified equivalents take precedence over
      // a visually similar piece with a different function.
      let priority = type ? (color ? 2 : 1) : 0
      if (comparable) priority = type && color ? 4 : 3
      if (sim >= 0.98 && !shoeDifference(candidate, piece)) priority = 5
      // Fine-grained comparisons should still find a back view when a label
      // is slightly wrong. The swap decision below requires a compatible role.
      const score =
        candidate.photo && candidate.photo === piece.photo
          ? 7
          : detailed && sim >= 0.85
            ? priority + sim + (type ? 0.004 : 0) + (color ? 0.004 : 0)
            : priority +
              sim +
              (type ? 0.075 : 0) +
              (color ? 0.085 : 0) +
              (material ? 0.02 : 0) +
              (sameName ? 0.03 : 0)
      return [{ piece, score, reason, visual: sim, comparable, ...(back && { back }) }]
    })
    .sort((a, b) => b.score - a.score || Number(!!a.piece.laundry) - Number(!!b.piece.laundry))
}

const quiet =
  /^(black|charcoal|white|ecru|ivory|grey|gray|cream|beige|tan|taupe|camel|brown|navy|gold|silver)$/i
const easyDenim = (p: Piece) => /denim/i.test(knownFabric(p)) && /blue/i.test(p.color)
const tone = (p: Piece) => quiet.test(shade(p.color)) || easyDenim(p)
const formal = (p: Piece) =>
  p.style === 'Elegant' || /heels|silk|satin|blazer/i.test(p.name + ' ' + knownFabric(p))
const athletic = (p: Piece) => /sweatpants|leggings|track pants|gym|running shorts|joggers/i.test(p.name)
// People do wear a hoodie with heels, but it is not the first outfit to suggest.
const relaxed = (a: Piece, b: Piece) => {
  const cozy = (p: Piece) => /hoodie|sweatshirt/i.test(p.name)
  return (cozy(a) && formal(b)) || (cozy(b) && formal(a))
}
const loud = /^(red|pink|purple|yellow|orange|green|lavender|mint|fuchsia|coral)$/i
function clash(a: Piece, b: Piece) {
  if ((formal(a) && athletic(b)) || (formal(b) && athletic(a))) return true
  const thick = /sweater|cardigan|jumper|hoodie|sweatshirt/i
  const fitted = /blazer|fitted jacket/i
  if ((thick.test(a.name) && fitted.test(b.name)) || (thick.test(b.name) && fitted.test(a.name)))
    return true
  return loud.test(a.color.trim()) && loud.test(b.color.trim()) && !sameColor(a, b)
}

// For shoes and base garments, these are the details that can rule out a
// combination after the shop piece and any locked layer have been checked.
function pairingGroup(piece: Piece) {
  const color = piece.color.trim().toLowerCase()
  return (
    (loud.test(color) ? color : '') +
    (formal(piece) ? ' formal' : '') +
    (athletic(piece) ? ' athletic' : '')
  )
}
const pairable: Record<Category, Category[]> = {
  Tops: ['Bottoms', 'Shoes', 'Bags', 'Outerwear', 'Accessories'],
  Bottoms: ['Tops', 'Outerwear', 'Shoes', 'Bags', 'Accessories'],
  Outerwear: ['Tops', 'Bottoms', 'Shoes', 'Dresses', 'Bags', 'Accessories'],
  Dresses: ['Shoes', 'Bags', 'Outerwear', 'Accessories'],
  Shoes: ['Bottoms', 'Tops', 'Dresses', 'Bags', 'Outerwear', 'Accessories'],
  Bags: ['Tops', 'Bottoms', 'Shoes', 'Dresses', 'Outerwear', 'Accessories'],
  Accessories: ['Tops', 'Bottoms', 'Shoes', 'Dresses', 'Outerwear', 'Bags'],
}
function compatible(a: Piece, b: Piece) {
  if (a.id === b.id || (a.photo && a.photo === b.photo)) return false
  // The sample suede jacket has a tee in its photo. It occupies both slots.
  if (bundledTop(a) && ['Tops', 'Dresses'].includes(b.category)) return false
  if (bundledTop(b) && ['Tops', 'Dresses'].includes(a.category)) return false
  return pairable[a.category].includes(b.category) && !clash(a, b)
}

// An unrelated dress cannot complete an outfit around a store shirt. Check
// the actual pairing before suggesting another basic or waiting for laundry.
export function shoppingGap(candidate: Piece, wardrobe: Piece[], pair?: Piece) {
  const pinned = pair ? [candidate, pair] : [candidate]
  const options = wardrobe.filter((p) => !p.tagSuggestion && pinned.every((item) => compatible(item, p)))
  return wardrobeGap(
    [...pinned, ...options],
    pinned.map((p) => p.id),
  )
}

function preferences(data: Data) {
  const votes = new Map<string, number>()
  const wears = wearStats(data.worn)
  for (const [ids, value] of Object.entries(data.ratings)) {
    for (const id of new Set(ids.split('|'))) votes.set(id, (votes.get(id) ?? 0) + value)
  }
  const saved = new Set(data.saved.flatMap((look) => look.ids))
  return (piece: Piece) =>
    (data.preference !== 'Any style' && piece.style === data.preference ? 1.5 : 0) +
    Math.min(2, Math.max(-2, votes.get(piece.id) ?? 0)) +
    (saved.has(piece.id) ? 0.6 : 0) +
    Math.min(0.9, (wears.get(piece.id)?.days ?? 0) * 0.18)
}

function match(candidate: Piece, piece: Piece, preference: number, weather: Weather): Relation[] {
  if (piece.laundry || piece.stored || piece.tagSuggestion || !compatible(candidate, piece)) return []
  const tonal = sameColor(candidate, piece),
    neutral = tone(piece)
  const shared = candidate.style !== 'Any style' && candidate.style === piece.style
  const hue = piece.color.toLowerCase(),
    base = candidate.color.toLowerCase()
  const reason = tonal
    ? 'Repeats the ' + hue + ' for a tonal look.'
    : easyDenim(piece)
      ? 'Blue denim keeps the look casual.'
      : /loafers|heels/i.test(piece.name) && !formal(candidate)
        ? 'Dresses up the ' + garment(candidate) + '.'
        : /sneaker|trainer/i.test(piece.name)
          ? 'Keeps the outfit relaxed for walking.'
          : /trousers/i.test(piece.name)
            ? 'Try the trousers for a more polished look.'
            : /trench/i.test(piece.name)
              ? 'A longer layer ties the outfit together.'
              : neutral && base
                ? piece.color + ' works as a neutral alongside ' + base + '.'
                : shared
                  ? 'Both pieces share the same ' + piece.style.toLowerCase() + ' feel.'
                  : tone(candidate)
                    ? 'Adds color to a neutral base.'
                    : 'Creates contrast with the new piece.'
  // Apply Today's weather guidance once to both the pairing list and every
  // outfit. Occasion-specific accessories are checked when adding extras.
  const score =
    (neutral ? 2 : 0) +
    (tonal ? 1.5 : 0) +
    (shared ? 1.5 : 0) +
    preference -
    (relaxed(candidate, piece) ? 4 : 0) +
    weatherFit(piece, weather, 'Everyday') * 9
  return [{ piece, score, reason }]
}
const themes: { occasion: Occasion; preferred: Style[]; focus: RegExp }[] = [
  {
    occasion: 'Everyday',
    preferred: ['Casual', 'Minimal', 'Sporty'],
    focus: /jeans|\btee|\bt[- ]?shirt|sneakers|sunglasses|crescent/i,
  },
  {
    occasion: 'Work',
    preferred: ['Classic', 'Minimal'],
    focus: /trousers|loafers|oxford|blazer|tote|button-down/i,
  },
  {
    occasion: 'Date night',
    preferred: ['Elegant', 'Classic'],
    focus: /satin|skirt|heels|hoops|dress|shoulder/i,
  },
  {
    occasion: 'Weekend',
    preferred: ['Casual', 'Streetwear'],
    focus: /sneakers|jeans|tote|sweater|utility/i,
  },
  {
    occasion: 'Evening',
    preferred: ['Elegant', 'Minimal'],
    focus: /silk|dress|satin|heels|leather|hoops/i,
  },
  {
    occasion: 'Travel',
    preferred: ['Sporty', 'Casual'],
    focus: /sneakers|trousers|\btee|\bt[- ]?shirt|tote|cardigan/i,
  },
]
// Advice supplies its own article or possessive, even for "My blue shirt".
export function garment(p: Piece) {
  return p.name
    .trim()
    .toLowerCase()
    .replace(/^my\s+/, '')
    .replace(/\bt[ ‐‑–—-]?shirt\b/g, 'T-shirt')
    .replace(/\bchelsea\b/g, 'Chelsea')
}
// Named after the last word, so a "Black midi skirt" becomes "a skirt in black".
function ownedInColor(piece: Piece) {
  const kind = garment(piece).split(' ').at(-1)!
  const pair = /[^s]s$/.test(kind)
  const article = pair ? '' : /^[aeiou]/.test(kind) ? 'an ' : 'a '
  return { pair, kind, text: article + kind + ' in ' + piece.color.trim().toLowerCase() }
}
function tipFor(candidate: Piece, rest: Piece[], occasion: Occasion) {
  const part = (category: Category) => rest.find((p) => p.category === category)
  const anchor = part('Bottoms') ?? part('Dresses') ?? rest[0]
  const bottom = garment(anchor)
  const name = garment(candidate)
  const shirt = part('Tops')
  const top = shirt && garment(shirt)
  const pair = part('Shoes')
  const shoes = pair && garment(pair)
  const echo = rest.find((p) => sameColor(candidate, p))
  if (candidate.category === 'Tops') {
    if (hasButtons(candidate) && /cardigan/.test(name)) {
      if (occasion === 'Work')
        return 'Try the cardigan buttoned up with your ' + bottom + ' for a clean neckline.'
      if (/skirt/.test(bottom))
        return 'Leave the bottom button open so the cardigan sits lightly over your ' + bottom + '.'
      return 'Button the cardigan halfway and leave the hem loose over the ' + bottom + '.'
    }
    if (/button-down|blouse|oxford|\bshirt\b/.test(name) && !/\bt[- ]?shirt/i.test(name))
      return 'Try a front tuck with the ' + bottom + ' to define the waist.'
    if (/\btee|\bt[- ]?shirt|tank top/i.test(name) && !/cropp?ed|crop top/i.test(name))
      return 'Tuck the ' + name + ' into the ' + bottom + ' and let a little fabric drape at the waist.'
  }
  if (candidate.category === 'Outerwear' && top) {
    if (/sweater|cardigan|hoodie/i.test(top))
      return 'Try the ' + name + ' over your ' + top + '. Check that you can move your arms comfortably.'
    return 'Wear the ' + name + ' open to show your ' + top + ' underneath.'
  }
  if (candidate.category === 'Bottoms' && top && /jeans|pants|trousers/.test(name) && shoes)
    return (
      'Pair the ' + name + ' with your ' + top + '. Check where the hem falls over your ' + shoes + '.'
    )
  if (candidate.category === 'Shoes' && /boot/i.test(name) && /jeans|pants|trousers/.test(bottom)) {
    if (/jeans/.test(bottom))
      return 'Try a single cuff on your ' + bottom + ' to keep the hem just above the boots.'
    return 'Try your ' + bottom + ' over the boots. Check that the hem falls cleanly without bunching.'
  }
  if (candidate.category === 'Bags' && occasion === 'Work')
    return 'Try the ' + name + ' with your ' + bottom + '. Check that your daily essentials fit.'
  if (echo) return 'Pair the ' + name + ' with your ' + garment(echo) + ' to repeat the color.'
  if (shoes && candidate.category === 'Dresses')
    return 'Start with your ' + shoes + ' and check where the hem of the ' + name + ' lands.'
  if (candidate.color && !tone(candidate) && tone(anchor))
    return 'Let the ' + name + ' stand out against your ' + bottom + '.'
  const finish = part('Shoes') ?? part('Bags')
  return (
    'Wear the ' +
    name +
    ' with your ' +
    bottom +
    (finish && finish !== anchor ? ' and ' + garment(finish) : '') +
    '.'
  )
}
function fitsInPlace(piece: Piece, rest: Piece[]) {
  return hasOutfitBase([piece, ...rest]) && rest.every((p) => compatible(piece, p))
}

// Two entries can describe essentially the same outfit even though the shopper
// owns both garments. Keep both in the wardrobe but count their look once.
function samePiece(a: Piece, b: Piece) {
  if (a.category !== b.category) return false
  if (a.id === b.id || (a.photo && a.photo === b.photo)) return true
  if (shoeDifference(a, b)) return false
  if (illustrated(a) || illustrated(b)) return sameTypeAndColor(a, b) && !detailDifference(a, b)
  const { similarity: visual, detailed } = visualMatch(a, b)
  if (visual >= 0.995) return true
  if (!sameColor(a, b)) return false
  if (visual >= 0.98) return true
  if (!sameType(a, b)) return false
  if (detailed || (features(a) && features(b))) return visual >= 0.965
  const left = knownFabric(a).trim()
  const right = knownFabric(b).trim()
  // With no comparable photos, a missing fabric tag is not evidence that
  // a second record of the same named item unlocks another outfit.
  return equal(a.name, b.name) && (!left || !right || equal(left, right))
}

type Ranked = { piece: Piece; rank: number }
const core = (p: Piece) => p.category === 'Tops' || p.category === 'Bottoms' || p.category === 'Dresses'
function sameBase(a: Piece[], b: Piece[], equivalent = samePiece) {
  return a.length === b.length && a.every((p) => b.some((q) => equivalent(p, q)))
}

function ideasFor(
  candidate: Piece,
  byCategory: Map<Category, Relation[]>,
  { weather, occasion: selected }: Data,
  pinned?: Piece,
) {
  const ideas: Idea[] = []
  const bases: Piece[][] = []
  const usage = new Map<string, number>()
  const fixed = pinned ? [candidate, pinned] : [candidate]
  // The same photo pair can recur in six shortlists and every outfit checked
  // against them. Cache only for this search so edits take effect immediately.
  const duplicates = new Map<Piece, Map<Piece, boolean>>()
  function equivalent(a: Piece, b: Piece) {
    if (a.category !== b.category) return false
    if (a === b) return true
    const [left, right] = a.id < b.id ? [a, b] : [b, a]
    let row = duplicates.get(left)
    if (!row) duplicates.set(left, (row = new Map()))
    const cached = row.get(right)
    if (cached !== undefined) return cached
    const same = samePiece(left, right)
    row.set(right, same)
    return same
  }
  const has = (category: Category) => fixed.some((p) => p.category === category)
  const rainy = ['Rainy', 'Snowy'].includes(weather.condition)
  // Start with the shopper's chosen occasion. Preserve the usual ordering
  // for the remaining options, without mutating the shared theme list.
  const order = [...themes].sort(
    (a, b) => Number(b.occasion === selected) - Number(a.occasion === selected),
  )
  for (const { occasion, preferred, focus } of order) {
    const night = occasion === 'Date night' || occasion === 'Evening'
    const ranked = (category: Category) =>
      (byCategory.get(category) ?? [])
        .filter(({ piece }) => !pinned || compatible(pinned, piece))
        .map(({ piece, score }) => {
          const label = piece.name + ' ' + knownFabric(piece)
          const rank =
            score +
            (preferred.includes(piece.style) ? 3 : 0) +
            (focus.test(label) ? 4 : 0) +
            (occasion === 'Work' && /loafer|trouser|button-down|blazer/i.test(piece.name) ? 2 : 0) -
            (usage.get(piece.id) ?? 0) * 4 -
            (rainy && /satin/i.test(label) ? 8 : 0) -
            (occasion === 'Travel' && /heels/i.test(label) ? 6 : 0)
          return { piece, rank }
        })
        .sort((a, b) => b.rank - a.rank)

    // Search complete combinations instead of committing to a top before
    // knowing whether the available bottoms and shoes can work with it.
    // Keep a small, distinct shortlist per slot for large closets.
    function pool(category: Category) {
      const known = fixed.find((p) => p.category === category)
      if (known) return [{ piece: known, rank: 0 }]
      const out: Ranked[] = []
      let groups: Set<string> | undefined
      for (const choice of ranked(category)) {
        // A dozen high-ranked red shirts can all clash with the only skirt.
        // Keep a few alternatives until we have an unrestricted option.
        if (out.length === 12 && !groups) {
          groups = new Set(out.map((entry) => pairingGroup(entry.piece)))
        }
        if (groups?.has('') || out.length === 16) break
        if (groups?.has(pairingGroup(choice.piece))) continue
        if (out.some((entry) => equivalent(choice.piece, entry.piece))) continue
        out.push(choice)
        groups?.add(pairingGroup(choice.piece))
      }
      return out
    }

    const shoes = pool('Shoes')
    let best: { items: Piece[]; score: number; ready: boolean } | undefined
    function consider(parts: Ranked[], preferredBase: boolean) {
      const score =
        parts.reduce((sum, item) => sum + item.rank, 0) / parts.length + (preferredBase ? 3 : 0)
      // Shoes are ranked highest first. Even the best pair cannot move a
      // lower-scoring combination ahead of the complete outfit already found.
      if (best?.ready && score + shoes[0].rank <= best.score) return
      if (!shoes.length && best && score <= best.score) return
      const items = [...fixed]
      for (const { piece } of parts) {
        if (items.includes(piece)) continue
        if (!items.every((p) => compatible(p, piece))) return
        items.push(piece)
      }
      const repeat = (look: Piece[]) => bases.some((prev) => sameBase(prev, look, equivalent))
      const base = items.filter(core)
      function offer(ready: boolean, value: number, footwear?: Piece) {
        if (best && best.ready && !ready) return
        if (best && best.ready === ready && value <= best.score) return
        best = {
          items: footwear && !items.includes(footwear) ? [...items, footwear] : items,
          score: value,
          ready,
        }
      }
      let wearable = false
      for (const { piece, rank } of shoes) {
        if (!items.includes(piece) && !items.every((p) => compatible(p, piece))) continue
        wearable = true
        if (repeat([...base, piece])) continue
        offer(true, score + rank, piece)
        return
      }
      if (!wearable && !repeat(base)) offer(false, score)
    }
    const hasBundledTop = fixed.some(bundledTop)
    if (!has('Dresses')) {
      const bottoms = pool('Bottoms')
      if (hasBundledTop) {
        for (const bottom of bottoms) consider([bottom], true)
      } else {
        for (const top of pool('Tops')) {
          for (const bottom of bottoms) consider([top, bottom], !night)
        }
      }
    }
    if (!has('Tops') && !has('Bottoms') && !hasBundledTop) {
      for (const dress of pool('Dresses')) consider([dress], night)
    }
    if (!best) continue
    const picked = best.items
    // Bags, accessories and extra layers are styling choices, not new outfits.
    function add(category: Category) {
      if (has(category)) return
      const choice = ranked(category).find(
        ({ piece }) =>
          !((night || rainy || occasion === 'Work') && /sunglasses/i.test(piece.name)) &&
          weatherFit(piece, weather, occasion) > -1 &&
          picked.every((p) => compatible(p, piece)),
      )
      if (choice) picked.push(choice.piece)
    }
    if (weather.temp < 13 || rainy) add('Outerwear')
    add('Bags')
    add('Accessories')
    if (picked.length < 2) continue
    bases.push(picked.filter((p) => core(p) || p.category === 'Shoes'))
    ideas.push({ occasion, items: picked, tip: tipFor(candidate, picked.slice(1), occasion) })
    for (const p of picked) usage.set(p.id, (usage.get(p.id) ?? 0) + 1)
    if (ideas.length === 5 || pinned) break
  }
  return ideas
}

function measureCoverage(ideas: Idea[], alternativesFor: (idea: Idea) => Piece[]) {
  const rows = ideas.map((idea) => ({
    idea,
    complete: completeOutfit(idea.items),
    alternatives: alternativesFor(idea),
  }))
  const complete = rows.filter((row) => row.complete).length
  const covered = rows.filter((row) => row.complete && row.alternatives.length).length
  const coverage: Coverage = { complete, covered, uncovered: complete - covered, rows }
  // The focus selector compares one piece. A possible swap on a partial row
  // still enables the preview, but is worth zero complete outfits.
  const byPiece = new Map<string, number>()
  for (const row of rows) {
    for (const piece of row.alternatives) {
      byPiece.set(piece.id, (byPiece.get(piece.id) ?? 0) + Number(row.complete))
    }
  }
  return { coverage, byPiece }
}

function decide(
  candidate: Piece,
  wardrobe: Piece[],
  similar: Comparison[],
  { coverage, byPiece }: ReturnType<typeof measureCoverage>,
  focus: Focus,
): Decision {
  const buttons = hasButtons(candidate)
  const candidateKind = kind(candidate)
  const label = candidate.color.trim().toLowerCase()
  const color = usableColor(label) ? label : ''
  const material = knownFabric(candidate).trim().toLowerCase()
  // When the fabric is still an estimate, a visible print is a more specific
  // choice than the general style. Confirmed fabric and buttons stay first.
  const pattern = namedPattern(candidate)
  const print = pattern && pattern !== 'plain'
  const feature = buttons
    ? 'buttons'
    : material || (print ? 'print' : candidate.style !== 'Any style' ? 'style' : '')
  const options: Decision['options'] =
    color && feature
      ? [
          { id: 'color', label: 'The ' + color },
          { id: 'feature', label: 'The ' + feature },
          { id: 'both', label: 'Both' },
        ]
      : []
  if (!color) focus = 'feature'
  else if (!feature) focus = 'color'

  // One alternative must be able to recreate each counted look. Do not combine
  // several pieces' coverage, or count every eligible pairing as another outfit.
  const comparisons = similar.map(({ piece, visual, comparable, back }) => {
    const hue = sameColor(candidate, piece)
    const detail = buttons
      ? hasButtons(piece)
      : material
        ? equal(material, knownFabric(piece))
        : print
          ? namedPattern(piece) === pattern
          : candidate.style !== 'Any style' && piece.style === candidate.style
    const wanted = focus === 'both' ? hue && detail : focus === 'color' ? hue : detail
    const covered = byPiece.get(piece.id) ?? 0
    const sameKind = sameType(candidate, piece)
    return { piece, hue, detail, wanted, covered, visual, sameKind, comparable, back }
  })
  const close = comparisons.find((c) => c.visual >= 0.98)
  // A near-identical photo might be a mislabeled item or in the wash. Keep
  // the warning, but don't hide a clean, verified alternative behind it.
  const best = comparisons
    .filter((c) => c.covered || (!coverage.complete && byPiece.has(c.piece.id)))
    .sort(
      (a, b) =>
        Number(b.wanted) - Number(a.wanted) ||
        b.covered - a.covered ||
        Number(b.visual >= 0.98) - Number(a.visual >= 0.98) ||
        Number(!!a.back) - Number(!!b.back) ||
        Number(b.detail) - Number(a.detail),
    )[0]
  const alternative = best?.piece
  const covered = best?.covered ?? 0
  const answer = (verdict: Decision['verdict'], headline: string, explanation: string): Decision => ({
    verdict,
    headline,
    explanation,
    alternative,
    covered,
    options,
  })
  const missing = 'Need more information'
  if (candidate.tagSuggestion) {
    return answer(
      missing,
      'Which piece are you checking?',
      'Confirm the garment type so we can compare it with the right pieces.',
    )
  }
  const pronoun =
    candidate.category === 'Shoes' ||
    /jeans|trousers|leggings|shorts|pants|joggers|chinos|culottes|sunglasses|hoops|earrings/i.test(
      candidate.name,
    )
      ? 'them'
      : 'it'
  const complete = coverage.rows.filter((r) => r.complete)
  if (close) {
    const match = best && best.visual >= 0.98 ? best : close
    const { piece, hue, sameKind, detail, wanted, comparable, back } = match
    const mismatch = detailDifference(candidate, piece)
    const shift = hue && focus !== 'feature' && shadeShift(candidate, piece)
    const conflict =
      piece.tagSuggestion ||
      piece.category !== candidate.category ||
      (candidateKind >= 0 && kind(piece) >= 0 && !sameKind) ||
      mismatch ||
      (!hue && color && piece.color.trim()) ||
      (focus !== 'color' && !detail && (buttons || !!material))
    const name = garment(piece)
    // A verified duplicate can be worth waiting for. Never count future
    // availability in today's coverage or put laundry in a wearable preview.
    const replaces =
      comparable &&
      sameKind &&
      hue &&
      wanted &&
      complete.length > 0 &&
      (match.covered === complete.length ||
        (piece.laundry &&
          match.visual >= 0.995 &&
          complete.every(({ idea }) => fitsInPlace(piece, idea.items.slice(1)))))
    const note =
      (piece.laundry ? ' It’s in the laundry.' : '') +
      (alternative && alternative !== piece ? ' Try your ' + garment(alternative) + ' instead.' : '')
    const check = shoeCheck(mismatch)
    const explanation = check
      ? 'The photo resembles your ' + name + '. ' + check
      : mismatch
        ? 'The ' + mismatch + ' differs from your ' + name + '. Check the details before deciding.'
        : conflict
          ? 'The photo looks like your ' +
            name +
            ', but the labels differ. Check the details before deciding.'
          : back
            ? 'Compare the front with your ' + name + ' before deciding.'
            : shift
              ? 'The store photo looks ' + shift + '. Compare the shades in daylight.'
              : 'Compare ' + pronoun + ' with your ' + name + ' before buying.'
    return answer(
      conflict || back || shift || !replaces ? 'Think twice' : 'Probably skip',
      back ? 'The back looks similar.' : 'There’s a very close visual match.',
      explanation + note,
    )
  }
  const category = wardrobe.filter((p) => p.category === candidate.category)
  const first = complete[0]?.idea.items.slice(1).filter((p) => core(p) || p.category === 'Shoes')
  const pairing = first?.slice(0, 2).map(garment).join(' and ')
  const suggestion = pairing ? 'Try ' + pronoun + ' with your ' + pairing + '.' : ''
  if (!category.length) {
    return answer(
      missing,
      'No ' + candidate.category.toLowerCase() + ' to compare yet.',
      (suggestion ? suggestion + ' ' : '') +
        'Add a piece you own in this category to check for similar items.',
    )
  }
  const unavailable = comparisons.find((c) => c.comparable && c.wanted && c.piece.laundry)
  if (!best?.wanted && unavailable) {
    return answer(
      'Think twice',
      'A similar piece is in the laundry.',
      'Compare your ' + garment(unavailable.piece) + ' after the wash.',
    )
  }
  const count = coverage.complete
  if (!best && candidate.category === 'Shoes') {
    const other = comparisons.find((c) => c.sameKind && !c.piece.laundry)
    const check = other && shoeCheck(shoeDifference(candidate, other.piece))
    if (other && check) {
      return answer(
        count ? 'Think twice' : missing,
        'These pairs serve different needs.',
        'Compare with your ' + garment(other.piece) + '. ' + check,
      )
    }
  }
  // A piece can complete an outfit without verifying what it is made of.
  // Keep that distinction in the headline when the shopper asks about fabric.
  if (best && covered && focus !== 'color' && !buttons && material && !knownFabric(best.piece).trim()) {
    return answer(
      count < 2 ? missing : 'Think twice',
      'Check the material first.',
      'Your ' +
        garment(best.piece) +
        ' could work in ' +
        (covered === 1 ? 'one look' : covered + ' looks') +
        '. Check ' +
        (pronoun === 'them' ? 'their' : 'its') +
        ' label for ' +
        material +
        '.',
    )
  }
  if (count < 2) {
    const listed = comparisons.find(({ piece, hue, sameKind }) => !piece.laundry && hue && sameKind)
    if (listed) {
      const difference = detailDifference(candidate, listed.piece)
      return answer(
        // Owning the same thing already is reason enough, even in a wardrobe
        // too small to show the looks it repeats.
        difference ? missing : 'Think twice',
        difference
          ? 'Same color, different ' + difference + '.'
          : 'Same type and color as a piece you own.',
        'Compare the fit and fabric with your ' + garment(listed.piece) + ' before buying.',
      )
    }
    // One outfit can't justify a purchase verdict. It can still show how
    // to wear the same pieces today with a verified, available alternative.
    if (count === 1 && best?.covered && pairing) {
      const owned = garment(best.piece)
      const cardigan =
        buttons &&
        /\bcardigan\b/i.test(candidate.name) &&
        /\b(sweater|jumper|pullover)\b/i.test(best.piece.name) &&
        !hasButtons(best.piece)
      const shade = best.hue && shadeShift(candidate, best.piece)
      const detail = shade
        ? ' The store photo looks ' + shade + '. Compare the shades in daylight.'
        : cardigan
          ? ' The cardigan can also be worn open over a tee.'
          : ''
      return answer(
        missing,
        cardigan && best.hue ? 'You have a similar knit.' : 'You can recreate this look.',
        'Try your ' + owned + ' with your ' + pairing + '.' + detail,
      )
    }
    return answer(
      missing,
      count
        ? 'One complete outfit so far.'
        : coverage.rows.length
          ? 'A promising start.'
          : 'No outfit to compare yet.',
      suggestion
        ? suggestion + ' Add another piece you wear often for a second look.'
        : (shoppingGap(candidate, wardrobe)?.hint ??
            'Add a few pieces you wear together to check more combinations.'),
    )
  }
  if (!color || (candidateKind < 0 && !features(candidate))) {
    return answer(
      missing,
      !color ? 'What color is it?' : 'What kind of piece is this?',
      'Edit the details to add a specific name and color for a better comparison.',
    )
  }
  if (!similar.length) {
    // Different shoes with the same clothes are useful previews, but
    // weak evidence that a new garment adds several ways to dress.
    const firstBase = complete[0].idea.items.filter(core)
    const onlyShoes = complete.every((r) => sameBase(firstBase, r.idea.items.filter(core)))
    if (onlyShoes)
      return answer(
        missing,
        'One base outfit, different shoes.',
        'Try it with another outfit you own before deciding. The looks here use the same clothes.',
      )
    const vectorLength = features(candidate)?.length
    const compared = category.some(
      (p) =>
        !p.tagSuggestion &&
        ((vectorLength && vectorLength === features(p)?.length) ||
          (candidateKind >= 0 && kind(p) >= 0 && usableColor(p.color.trim()))),
    )
    if (!compared) {
      return answer(
        missing,
        'Check your wardrobe details.',
        'Add a photo or confirm the type and color of a piece you own in this category.',
      )
    }
    const interest =
      focus === 'feature' && material
        ? 'Check the label for ' + material + ' before buying.'
        : suggestion
    return answer(
      'Great addition',
      'It works in ' + count + ' outfits.',
      'Nothing similar among the ' + candidate.category.toLowerCase() + '. ' + interest,
    )
  }
  if (!best) {
    const item = similar[0].piece
    const mismatch = detailDifference(candidate, item)
    // The same kind of garment in other colors is worth knowing about, but it is
    // no replacement. Say what would be new instead of only pointing at it.
    const others = comparisons.filter((c) => c.sameKind)
    const fresh =
      others.length > 0 &&
      others.length === similar.length &&
      others.every(({ piece, hue }) => !hue && usableColor(piece.color.trim())) &&
      (!pattern || pattern === 'plain')
    if (fresh && !mismatch && !item.laundry && !item.stored) {
      const { pair, kind, text } = ownedInColor(item)
      const article = /^[aeiou]/.test(color) ? 'An ' : 'A '
      const works = ` works in ${count} outfits. `
      // The headline carries the doubt, and the line below it both sides.
      return others.length === 1
        ? answer(
            'Think twice',
            'You own ' + text + '.',
            article +
              color +
              (pair ? ' pair' : ' one') +
              works +
              `Is a second ${pair ? 'pair' : kind} worth it?`,
          )
        : answer(
            'Think twice',
            `You own ${others.length} in other colors.`,
            article + color + (pair ? ' pair' : ' one') + works + 'Do you need another?',
          )
    }
    return answer(
      'Think twice',
      similar.length === 1 ? 'Compare the similar piece first.' : 'Compare the similar pieces first.',
      mismatch
        ? 'Compare the ' + mismatch + ' with your ' + garment(item) + '. Try both with the same outfit.'
        : item.laundry || item.stored
          ? 'The closest match is your ' +
            garment(item) +
            (item.laundry ? '. It’s in the laundry' : '. It’s put away') +
            ', so these outfits leave it out.'
          : 'Start with your ' + garment(item) + '. We didn’t find an easy swap in these outfits.',
    )
  }

  const all = covered === count
  const noun = coverage.rows.length > count ? ' complete looks.' : ' looks.'
  const headline = all
    ? 'You can already wear ' + (count === 2 ? 'both' : 'all ' + count) + noun
    : 'This swap works in ' + covered + ' of ' + count + noun
  const name = garment(best.piece)
  const cardigan = buttons && /\bcardigan\b/i.test(candidate.name) && !!color
  const otherColor = best.piece.color.trim().toLowerCase()
  const otherCardigan = cardigan && best.detail && /\bcardigan\b/.test(name) && !best.hue && !!otherColor
  const sweater = comparisons.some((c) => c.hue && /\bsweater\b/i.test(c.piece.name))
  if (otherCardigan && sweater && focus === 'both' && !comparisons.some((c) => c.wanted)) {
    const article = (hue: string) => (/^[aeiou]/.test(hue) ? 'an ' : 'a ') + hue
    return answer(
      'Think twice',
      color[0].toUpperCase() + color.slice(1) + ' with buttons would be new.',
      'You have ' +
        article(color) +
        ' sweater and ' +
        article(otherColor) +
        ' cardigan. This one combines both details.',
    )
  }
  const { sameKind } = best
  if (illustrated(best.piece) && sameKind && best.hue && best.wanted) {
    return answer(
      'Think twice',
      /[^s]s$/.test(name) ? 'You already have a pair like this.' : 'You already have one like this.',
      'Your ' +
        name +
        (/[^s]s$/.test(name) ? ' match' : ' matches') +
        ' the type and color. Compare the fit and fabric in person.',
    )
  }
  // A similar category alone (e.g. any other jacket) cannot justify skipping.
  const convincing =
    (buttons && best.detail && sameKind && best.visual >= 0.85) ||
    (best.hue && (best.visual >= 0.92 || (sameKind && best.detail && !!material && best.visual >= 0.85)))
  if (best.back)
    return answer(
      'Think twice',
      headline,
      'The back looks similar. Compare the front with your ' + name + '.',
    )
  const shift = best.hue && focus !== 'feature' && shadeShift(candidate, best.piece)
  if (shift)
    return answer(
      'Think twice',
      headline,
      'The store photo looks ' + shift + '. Compare the shades in daylight.',
    )
  const verdict = best.wanted && all && convincing ? 'Probably skip' : 'Think twice'
  if (cardigan && focus === 'color' && /\bsweater\b/.test(name) && best.hue) {
    return answer(
      verdict,
      headline,
      'Try your ' + color + ' sweater first. The cardigan adds a layer you can wear open.',
    )
  }
  if (otherCardigan && focus === 'feature') {
    return answer(
      verdict,
      'Your ' + otherColor + ' cardigan buttons up, too.',
      'Wear it open over a tee or button it up. Choose the new one if you’d prefer that look in ' +
        color +
        '.',
    )
  }
  const reason = 'Try your ' + name + ' first. '
  const sameDetail = buttons
    ? 'Both have buttons.'
    : material
      ? 'Both are tagged as ' + material + '.'
      : print
        ? 'The prints are similar. Compare the scale in person.'
        : 'They have a similar style.'
  if (best.wanted) {
    if (focus === 'both') return answer(verdict, headline, reason + 'Both details match.')
    if (focus === 'feature') return answer(verdict, headline, reason + sameDetail)
    return answer(verdict, headline, reason + 'Both give the outfit a similar shade of ' + color + '.')
  }
  const difference =
    focus === 'both' && !best.detail && !best.hue
      ? 'both details'
      : focus === 'feature' || best.hue
        ? 'the ' + feature
        : 'the color'
  return {
    ...answer(verdict, headline, reason + 'Compare ' + difference + ' before you decide.'),
    fallbackSwap: true,
  }
}

export function checkPurchase(candidate: Piece, data: Data, wardrobe: Piece[]) {
  const items = [...new Map(wardrobe.map((p) => [p.id, p])).values()].filter(
    (p) => p.id !== candidate.id,
  )
  const similar = similarTo(candidate, items)
  const similarIds = new Set(similar.map((m) => m.piece.id))
  const preference = preferences(data)
  const matches = items
    .filter((p) => !similarIds.has(p.id))
    .flatMap((p) => match(candidate, p, preference(p), data.weather))
    .sort((a, b) => b.score - a.score)
  const byCategory = new Map<Category, Relation[]>()
  const byId = new Map<string, Piece>()
  for (const entry of matches) {
    const { piece } = entry
    byId.set(piece.id, piece)
    const bucket = byCategory.get(piece.category)
    if (bucket) bucket.push(entry)
    else byCategory.set(piece.category, [entry])
  }
  const ideas = ideasFor(candidate, byCategory, data)
  // Prefer one pairing per role from the outfit we actually show. The
  // highest-scoring items in isolation don't always work together.
  const order = pairable[candidate.category]
  const first = order
    .map((cat) => {
      const choices = byCategory.get(cat)
      return choices?.find((m) => ideas[0]?.items.includes(m.piece)) ?? choices?.[0]
    })
    .filter((m): m is Relation => !!m)
    .sort(
      (a, b) =>
        Number(!!ideas[0]?.items.includes(b.piece)) - Number(!!ideas[0]?.items.includes(a.piece)),
    )
  const pairs = [...first, ...matches.filter((m) => !first.includes(m))]
  function withMatch(piece: Piece) {
    const pinned = byId.get(piece.id)
    if (!pinned || piece.laundry) return
    return (
      ideas.find((i) => i.items.some((p) => p.id === pinned.id)) ??
      ideasFor(candidate, byCategory, data, pinned)[0]
    )
  }
  // Rebuild a previously saved suggestion from the current wardrobe, even if
  // a different one now ranks first for that occasion. Never add it to totals.
  function restore(
    look: Pick<Look, 'ids' | 'occasion'>,
    purpose: 'wear' | 'save' = 'wear',
  ): Idea | undefined {
    const { ids, occasion } = look
    if (
      !Array.isArray(ids) ||
      ids.length < 2 ||
      ids[0] !== candidate.id ||
      candidate.laundry ||
      !occasions.includes(occasion)
    )
      return
    const items = [candidate]
    for (const id of ids.slice(1)) {
      // A purchase can keep a previously chosen outfit while its pieces are
      // in the wash. Neither suggestions nor substitutions see those pieces.
      const piece =
        byId.get(id) ??
        (purpose === 'save' && !similarIds.has(id)
          ? wardrobe.find((p) => p.id === id && p.laundry && !p.tagSuggestion)
          : undefined)
      if (!piece || items.some((p) => !compatible(p, piece))) return
      items.push(piece)
    }
    if (!hasOutfitBase(items)) return
    return { occasion, items, tip: tipFor(candidate, items.slice(1), occasion) }
  }

  const alternatives = similar
    .filter(({ comparable, piece }) => comparable && !piece.laundry && piece.id !== candidate.id)
    .map(({ piece }) => piece)
  const substitutes = new Map(alternatives.map((piece) => [piece.id, piece]))
  // Validate supporting pieces once per outfit, even if a large wardrobe
  // has dozens of possible replacements for the shop piece.
  function supportingPieces(idea: Idea) {
    if (
      candidate.laundry ||
      idea.items[0]?.id !== candidate.id ||
      idea.items[0].laundry ||
      idea.items[0].category !== candidate.category ||
      idea.items.length < 2
    )
      return
    const rest: Piece[] = []
    for (const p of idea.items.slice(1)) {
      const current = byId.get(p.id)
      if (
        !current ||
        p.laundry ||
        current.laundry ||
        p.category !== current.category ||
        rest.some((other) => !compatible(current, other))
      )
        return
      rest.push(current)
    }
    return rest
  }
  function canSwap(idea: Idea, piece: Piece) {
    const replacement = substitutes.get(piece.id)
    if (!replacement || replacement.laundry || piece.laundry || piece.category !== candidate.category)
      return false
    const rest = supportingPieces(idea)
    return !!rest && fitsInPlace(replacement, rest)
  }
  function alternativesFor(idea: Idea) {
    if (!alternatives.length) return []
    const rest = supportingPieces(idea)
    return rest ? alternatives.filter((piece) => !piece.laundry && fitsInPlace(piece, rest)) : []
  }
  // Keep the store piece fixed. Reuse wishlist validation so every preview
  // can be saved and reconstructed, including combinations outside the ranking.
  function variants(idea: Idea, slot: number, wearing?: Piece): Idea[] {
    const target = idea.items[slot]
    if (!target || slot === 0 || !byId.has(target.id)) return []
    const ids = idea.items.map((p) => p.id)
    const shown = new Set<string>()
    return (byCategory.get(target.category) ?? []).flatMap(({ piece }) => {
      if ((piece.photo && shown.has(piece.photo)) || samePiece(target, piece)) return []
      ids[slot] = piece.id
      const option = restore({ ids, occasion: idea.occasion })
      if (!option || (wearing && !canSwap(option, wearing))) return []
      if (piece.photo) shown.add(piece.photo)
      return [option]
    })
  }
  const measured = measureCoverage(ideas, alternativesFor)
  function decision(focus: Focus) {
    return decide(candidate, items, similar, measured, focus)
  }
  return {
    similar,
    pairs,
    ideas,
    withMatch,
    canSwap,
    decision,
    coverage: measured.coverage,
    restore,
    alternativesFor,
    variants,
  }
}
