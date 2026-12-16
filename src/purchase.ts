import { knownFabric } from './fabric.ts'
import { wearStats } from './wear.ts'
import { features, visualMatch } from './appearance.ts'
import {
  freshData,
  hasButtons,
  occasions,
  wardrobeHint,
  type Data,
  type Look,
  type Piece,
  type Category,
  type Occasion,
  type Style,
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
type Comparison = Relation & { visual: number; comparable: boolean }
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
const shade = (color: string) =>
  color
    .toLowerCase()
    .trim()
    .replace(/\bgrey\b/g, 'gray')
    .replace(/^navy blue$/, 'navy')
export const sameColor = (a: Piece, b: Piece) => !!a.color.trim() && shade(a.color) === shade(b.color)

// Match within the confirmed category. “Bootcut jeans”, “shirt dress” and
// “Oxford shoes” each contain a word that can point to another garment.
const kindNames: Record<Category, RegExp[]> = {
  Tops: [
    /\bcardigans?\b/,
    /\b(sweaters?|jumpers?|pullovers?)\b/,
    /\b(t[- ]?shirts?|tees?)\b/,
    /\b(tank(?: tops?)?|camisoles?|camis?)\b/,
    /\bpolo(?: shirts?)?\b/,
    /\bsweatshirts?\b/,
    /\b(blouses?|button[ -](?:down|up)|oxford|shirts?)\b/,
    /\bcrop tops?\b/,
    /\bhoodies?\b/,
  ],
  Outerwear: [/puffer|parka|winter coat/, /trench|coat/, /blazer/, /jacket|bomber/],
  Bottoms: [
    /\bjeans?\b/,
    /sweatpants|track pants|joggers/,
    /leggings/,
    /pants|trousers|chinos|slacks/,
    /skirt/,
    /shorts/,
  ],
  Shoes: [
    /sneaker|trainer|running shoes/,
    /boot/,
    /loafer/,
    /sandal/,
    /heels?|slingback|pumps/,
    /\bflats?\b/,
    /oxford|brogue|derby/,
  ],
  Bags: [
    /tote|shopper/,
    /backpack|rucksack/,
    /handbag|shoulder bag|crescent bag|crossbody|purse/,
    /clutch/,
  ],
  Dresses: [/jumpsuit|romper/, /dress/],
  Accessories: [
    /sunglasses/,
    /earrings|hoops/,
    /necklace/,
    /scarf/,
    /\b(?:hat|cap)\b/,
    /\bwatch\b/,
    /\bbelt\b/,
  ],
}
// Renaming a basic to a nickname should not hide its selected garment type.
// An explicit change of type or category always takes priority.
const originals = new Map([...freshData().items, ...examples].map((p) => [p.id, p]))
function kind(p: Piece) {
  const name = p.name.toLowerCase().replace(/[‐‑–]/g, '-')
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
export function sameTypeAndColor(a: Piece, b: Piece) {
  return sameColor(a, b) && sameType(a, b)
}
const illustrated = (p: Piece) => !!p.template && !p.photo

export function similarTo(candidate: Piece, wardrobe: Piece[]): Comparison[] {
  const candidateKind = kind(candidate)
  const featureCount = features(candidate)?.length
  const knit = /\b(cardigan|sweater|jumper|pullover)\b/i
  return wardrobe
    .flatMap((piece) => {
      const { similarity: sim, detailed, back } = visualMatch(candidate, piece)
      if (piece.category !== candidate.category && sim < (detailed ? 0.91 : 0.98)) return []
      const color = sameColor(candidate, piece),
        material = equal(knownFabric(candidate), knownFabric(piece))
      const typed = candidateKind >= 0 && kind(piece) >= 0
      const type = typed && piece.category === candidate.category && candidateKind === kind(piece)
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
      let reason = 'Same name'
      if (sim >= 0.98) reason = 'Very close visual match'
      else if (differentRole) reason = 'Similar appearance, different type'
      else if (back && sim >= 0.92) reason = 'Similar back view'
      else if (type && color) reason = 'Same type and color'
      else if (type) reason = candidate.color && piece.color ? 'Same type, different color' : 'Same type'
      else if (sameKnitColor && sim < 0.85) reason = 'Knitwear in the same color'
      else if (color && material) reason = 'Same color and fabric'
      else if (color) reason = sim >= 0.85 ? 'Similar color and cut' : 'Same color'
      else if (sim >= 0.88) reason = material ? 'Similar shape and fabric' : 'Similar shape'
      const compared = detailed || (featureCount && featureCount === features(piece)?.length)
      const corroborated = compared
        ? sim >= 0.8
        : color ||
          material ||
          (!illustrated(piece) &&
            !illustrated(candidate) &&
            piece.style !== 'Any style' &&
            piece.style === candidate.style) ||
          (hasButtons(candidate) && hasButtons(piece))
      const comparable =
        !differentRole &&
        !piece.tagSuggestion &&
        !candidate.tagSuggestion &&
        ((corroborated && (type || sameKnitColor)) ||
          sim >= 0.9 ||
          (sim >= 0.85 && color) ||
          (sim >= 0.88 && material))
      // Actual near-duplicates and verified equivalents take precedence over
      // a visually similar piece with a different function.
      const priority = sim >= 0.98 ? 3 : type && color && corroborated ? 2 : comparable ? 1 : 0
      // Fine-grained comparisons should still find a back view when a label
      // is slightly wrong. The swap decision below requires a compatible role.
      const score =
        candidate.photo && candidate.photo === piece.photo
          ? 6
          : detailed && sim >= 0.85
            ? (sim >= 0.98 ? 4 : 3) + sim + (type ? 0.004 : 0) + (color ? 0.004 : 0)
            : priority +
              sim +
              (type ? 0.075 : 0) +
              (color ? 0.085 : 0) +
              (material ? 0.02 : 0) +
              (sameName ? 0.03 : 0)
      return [{ piece, score, reason, visual: sim, comparable }]
    })
    .sort((a, b) => b.score - a.score)
}

const quiet =
  /^(black|charcoal|white|ecru|ivory|grey|gray|cream|beige|tan|taupe|camel|brown|navy|gold|silver)$/i
const easyDenim = (p: Piece) => /denim/i.test(knownFabric(p)) && /blue/i.test(p.color)
const tone = (p: Piece) => quiet.test(p.color.trim()) || easyDenim(p)
const formal = (p: Piece) =>
  p.style === 'Elegant' || /heels|silk|satin|blazer/i.test(p.name + ' ' + knownFabric(p))
const athletic = (p: Piece) => /sweatpants|leggings|track pants|gym|running shorts|joggers/i.test(p.name)
function clash(a: Piece, b: Piece) {
  if ((formal(a) && athletic(b)) || (formal(b) && athletic(a))) return true
  const thick = /sweater|cardigan|jumper|hoodie|sweatshirt/i
  const fitted = /blazer|fitted jacket/i
  if ((thick.test(a.name) && fitted.test(b.name)) || (thick.test(b.name) && fitted.test(a.name)))
    return true
  const loud = /^(red|pink|purple|yellow|orange|green|lavender|mint|fuchsia|coral)$/i
  return loud.test(a.color) && loud.test(b.color) && !sameColor(a, b)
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
  if (a.id === 'suede' && ['Tops', 'Dresses'].includes(b.category)) return false
  if (b.id === 'suede' && ['Tops', 'Dresses'].includes(a.category)) return false
  return pairable[a.category].includes(b.category) && !clash(a, b)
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

function match(candidate: Piece, piece: Piece, preference: number): Relation[] {
  if (piece.laundry || !compatible(candidate, piece)) return []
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
        ? 'Dresses up the ' + candidate.name.toLowerCase() + '.'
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
  const score = (neutral ? 2 : 0) + (tonal ? 1.5 : 0) + (shared ? 1.5 : 0) + preference
  return [{ piece, score, reason }]
}
const themes: { occasion: Occasion; preferred: Style[]; focus: RegExp }[] = [
  {
    occasion: 'Everyday',
    preferred: ['Casual', 'Minimal', 'Sporty'],
    focus: /jeans|tee|t[- ]?shirt|sneakers|sunglasses|crescent/i,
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
    focus: /sneakers|trousers|tee|t[- ]?shirt|tote|cardigan/i,
  },
]
function garment(p: Piece) {
  return p.name.toLowerCase().replace(/\bt[- ]?shirt\b/g, 'T-shirt')
}
function tipFor(candidate: Piece, rest: Piece[], occasion: Occasion) {
  const part = (category: Category) => rest.find((p) => p.category === category)
  const anchor = part('Bottoms') ?? part('Dresses') ?? rest[0]
  const bottom = garment(anchor)
  const name = garment(candidate)
  const shirt = part('Tops')
  const top = shirt && garment(shirt)
  const shoes = part('Shoes')?.name.toLowerCase()
  const echo = rest.find((p) => sameColor(candidate, p))
  if (candidate.category === 'Tops') {
    if (hasButtons(candidate) && /cardigan/.test(name)) {
      if (occasion === 'Work')
        return 'Try the cardigan buttoned up with your ' + bottom + ' for a clean neckline.'
      if (/skirt/.test(bottom))
        return 'Leave the bottom button open so the cardigan sits lightly over your ' + bottom + '.'
      return 'Button the cardigan halfway and leave the hem loose over the ' + bottom + '.'
    }
    if (/button-down|blouse|oxford|\bshirt\b/.test(name) && !/t[- ]?shirt/.test(name))
      return 'Try a front tuck with the ' + bottom + ' to define the waist.'
    if (/tee|t[- ]?shirt|tank top/i.test(name) && !/cropp?ed|crop top/i.test(name))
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
  if (echo) return 'Pair the ' + name + ' with your ' + echo.name.toLowerCase() + ' to repeat the color.'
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
    (finish && finish !== anchor ? ' and ' + finish.name.toLowerCase() : '') +
    '.'
  )
}
function hasOutfitBase(items: Piece[]) {
  return (
    items.some((p) => p.category === 'Dresses') ||
    (items.some((p) => p.category === 'Tops' || p.id === 'suede') &&
      items.some((p) => p.category === 'Bottoms'))
  )
}

// Two entries can describe essentially the same outfit even though the shopper
// owns both garments. Keep both in the wardrobe but count their look once.
function samePiece(a: Piece, b: Piece) {
  if (a.category !== b.category) return false
  if (a.id === b.id || (a.photo && a.photo === b.photo)) return true
  const sameLabel = sameTypeAndColor(a, b)
  if (sameLabel && (illustrated(a) || illustrated(b))) return true
  const { similarity: visual } = visualMatch(a, b)
  if (visual >= 0.995 || (sameColor(a, b) && visual >= 0.98)) return true
  if (!sameLabel) return false
  if (features(a) && features(b)) return visual >= 0.965
  return equal(a.name, b.name) && equal(knownFabric(a), knownFabric(b))
}

type Ranked = { piece: Piece; rank: number }
const core = (p: Piece) => p.category === 'Tops' || p.category === 'Bottoms' || p.category === 'Dresses'
function sameBase(a: Piece[], b: Piece[]) {
  return a.length === b.length && a.every((p) => b.some((q) => samePiece(p, q)))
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
            (rainy && /suede|sandals|satin/i.test(label) ? 8 : 0) -
            (weather.temp > 23 && /wool|cashmere|sweater|hoodie/i.test(label) ? 5 : 0) -
            (weather.temp < 10 && /sandals|shorts|tank top/i.test(label) ? 8 : 0) -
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
      for (const choice of ranked(category)) {
        if (out.some((entry) => samePiece(choice.piece, entry.piece))) continue
        out.push(choice)
        if (out.length === 12) break
      }
      return out
    }

    const shoes = pool('Shoes')
    let best: { items: Piece[]; score: number; ready: boolean } | undefined
    function consider(parts: Ranked[], preferredBase: boolean) {
      const items = [...fixed]
      for (const { piece } of parts) {
        if (items.includes(piece)) continue
        if (!items.every((p) => compatible(p, piece))) return
        items.push(piece)
      }
      const repeat = (look: Piece[]) => bases.some((prev) => sameBase(prev, look))
      const base = items.filter(core)
      const score =
        parts.reduce((sum, item) => sum + item.rank, 0) / parts.length + (preferredBase ? 3 : 0)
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
    const bundledTop = fixed.some((p) => p.id === 'suede')
    if (!has('Dresses')) {
      const bottoms = pool('Bottoms')
      if (bundledTop) {
        for (const bottom of bottoms) consider([bottom], true)
      } else {
        for (const top of pool('Tops')) {
          for (const bottom of bottoms) consider([top, bottom], !night)
        }
      }
    }
    if (!has('Tops') && !has('Bottoms') && !bundledTop) {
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
          (!rainy || !/suede/i.test(knownFabric(piece))) &&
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

function measureCoverage(
  ideas: Idea[],
  alternatives: Piece[],
  canSwap: (idea: Idea, piece: Piece) => boolean,
) {
  const rows = ideas.map((idea) => ({
    idea,
    complete: hasOutfitBase(idea.items) && idea.items.some((p) => p.category === 'Shoes'),
    alternatives: alternatives.filter((piece) => canSwap(idea, piece)),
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
  const color = candidate.color.trim().toLowerCase()
  const material = knownFabric(candidate).trim().toLowerCase()
  const feature = buttons ? 'buttons' : material || 'style'
  const options: Decision['options'] = color
    ? [
        { id: 'color', label: 'The ' + color },
        { id: 'feature', label: 'The ' + feature },
        { id: 'both', label: 'Both' },
      ]
    : []
  if (!color) focus = 'feature'

  // One alternative must be able to recreate each counted look. Do not combine
  // several pieces' coverage, or count every eligible pairing as another outfit.
  const comparisons = similar.map(({ piece, visual }) => {
    const hue = sameColor(candidate, piece)
    const detail = buttons
      ? hasButtons(piece)
      : material
        ? equal(material, knownFabric(piece))
        : piece.style === candidate.style
    const wanted = focus === 'both' ? hue && detail : focus === 'color' ? hue : detail
    const covered = byPiece.get(piece.id) ?? 0
    const sameKind = sameType(candidate, piece)
    return { piece, hue, detail, wanted, covered, visual, sameKind }
  })
  const close = comparisons.find((c) => c.visual >= 0.98)
  const best = comparisons
    .filter(
      (c) =>
        (c.covered || (!coverage.complete && byPiece.has(c.piece.id))) && (!close || c.visual >= 0.98),
    )
    .sort(
      (a, b) =>
        Number(b.wanted) - Number(a.wanted) ||
        b.covered - a.covered ||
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
  if (close) {
    const { piece, hue, sameKind, detail } = best ?? close
    const note = piece.laundry ? ' It’s currently in the laundry.' : ''
    const conflict =
      piece.tagSuggestion ||
      piece.category !== candidate.category ||
      (candidateKind >= 0 && kind(piece) >= 0 && !sameKind) ||
      (!hue && color && piece.color.trim()) ||
      (focus !== 'color' && !detail && (buttons || !!material))
    const name = piece.name.toLowerCase()
    // A resemblance alone can't establish how useful a replacement would be.
    const replaces = best?.wanted && best.covered > 0 && best.covered === coverage.complete
    return answer(
      conflict || !replaces ? 'Think twice' : 'Probably skip',
      'There’s a very close visual match.',
      (conflict
        ? 'The photo looks like your ' +
          name +
          ', but the labels differ. Check the details before deciding.'
        : 'Compare it with your ' + name + ' before buying.') + note,
    )
  }
  const category = wardrobe.filter((p) => p.category === candidate.category)
  const complete = coverage.rows.filter((r) => r.complete)
  const first = complete[0]?.idea.items.slice(1).filter((p) => core(p) || p.category === 'Shoes')
  const pairing = first?.slice(0, 2).map(garment).join(' and ')
  const pronoun =
    candidate.category === 'Shoes' ||
    /jeans|trousers|leggings|shorts|pants|sunglasses|hoops|earrings/i.test(candidate.name)
      ? 'them'
      : 'it'
  const suggestion = pairing ? 'Try ' + pronoun + ' with your ' + pairing + '.' : ''
  if (!category.length) {
    return answer(
      missing,
      'No ' + candidate.category.toLowerCase() + ' to compare yet.',
      (suggestion ? suggestion + ' ' : '') +
        'Add a piece you own in this category to check for similar items.',
    )
  }
  const unavailable = comparisons.find((c) => c.wanted && c.piece.laundry)
  if (!best?.wanted && unavailable) {
    return answer(
      'Think twice',
      'A similar piece is in the laundry.',
      'Check your ' + unavailable.piece.name.toLowerCase() + ' again when it’s clean.',
    )
  }
  const count = coverage.complete
  if (count < 2) {
    const listed = comparisons.find(({ piece, hue, sameKind }) => !piece.laundry && hue && sameKind)
    if (listed) {
      return answer(
        missing,
        'Same type and color as a piece you own.',
        'Compare the fit and fabric with your ' + listed.piece.name.toLowerCase() + ' before buying.',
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
        : (wardrobeHint([candidate, ...wardrobe]) ??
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
          (candidateKind >= 0 && kind(p) >= 0 && p.color.trim())),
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
      'No close match among the ' + candidate.category.toLowerCase() + ' checked. ' + interest,
    )
  }
  if (!best) {
    return answer(
      'Think twice',
      'Compare the similar pieces first.',
      'Check your ' +
        similar[0].piece.name.toLowerCase() +
        ' first. We couldn’t verify a swap in these outfits.',
    )
  }

  const all = covered === count
  const noun = coverage.rows.length > count ? ' complete looks.' : ' looks.'
  const headline = all
    ? 'You can already wear ' + (count === 2 ? 'both' : 'all ' + count) + noun
    : 'This swap works in ' + covered + ' of ' + count + noun
  const name = best.piece.name.toLowerCase()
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
      headline,
      'Your ' + name + ' matches by type and color. Compare the fit and fabric in person.',
    )
  }
  // A similar category alone (e.g. any other jacket) cannot justify skipping.
  const convincing =
    (buttons && best.detail && sameKind && best.visual >= 0.85) ||
    (best.hue && (best.visual >= 0.92 || (sameKind && best.detail && !!material && best.visual >= 0.85)))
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
    .flatMap((p) => match(candidate, p, preference(p)))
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
  function restore(look: Pick<Look, 'ids' | 'occasion'>): Idea | undefined {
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
      const piece = byId.get(id)
      if (!piece || piece.laundry || items.some((p) => !compatible(p, piece))) return
      items.push(piece)
    }
    if (!hasOutfitBase(items)) return
    return { occasion, items, tip: tipFor(candidate, items.slice(1), occasion) }
  }

  const alternatives = similar
    .filter(({ comparable, piece }) => comparable && !piece.laundry && piece.id !== candidate.id)
    .map(({ piece }) => piece)
  const substitutes = new Map(alternatives.map((piece) => [piece.id, piece]))
  function canSwap(idea: Idea, piece: Piece) {
    const replacement = substitutes.get(piece.id)
    if (
      !replacement ||
      replacement.laundry ||
      piece.laundry ||
      piece.category !== candidate.category ||
      idea.items[0]?.id !== candidate.id ||
      idea.items.length < 2
    )
      return false
    const rest = idea.items.slice(1)
    return (
      hasOutfitBase([replacement, ...rest]) &&
      rest.every((p) => {
        const current = byId.get(p.id)
        return current && !p.laundry && !current.laundry && compatible(replacement, current)
      })
    )
  }
  function alternativesFor(idea: Idea) {
    return alternatives.filter((piece) => canSwap(idea, piece))
  }
  // Keep the store piece fixed. Reuse wishlist validation so every preview
  // can be saved and reconstructed, including combinations outside the ranking.
  function variants(idea: Idea, slot: number, wearing?: Piece): Idea[] {
    const target = idea.items[slot]
    if (!target || slot === 0 || !byId.has(target.id)) return []
    const ids = idea.items.map((p) => p.id)
    return (byCategory.get(target.category) ?? []).flatMap(({ piece }) => {
      if (samePiece(target, piece)) return []
      ids[slot] = piece.id
      const option = restore({ ids, occasion: idea.occasion })
      if (!option || (wearing && !canSwap(option, wearing))) return []
      return [option]
    })
  }
  const measured = measureCoverage(ideas, alternatives, canSwap)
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
