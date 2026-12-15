import { references } from './references.ts'
import {
  freshData,
  hasButtons,
  isPersonal,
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
  covered: number
  options: { id: Focus; label: string }[]
}
const equal = (a: string, b: string) => !!a.trim() && a.toLowerCase().trim() === b.toLowerCase().trim()
const kindNames = [
  /cardigan/,
  /sweater|jumper|pullover/,
  /\bt[- ]?shirt|\btee\b/,
  /tank top|camisole/,
  /polo shirt/,
  /sweatshirt/,
  /blouse|button.down|button.up|oxford|\bshirt\b/,
  /crop top/,
  /hoodie/,
  /trench|coat|parka/,
  /jacket|bomber/,
  /blazer/,
  /jeans/,
  /sweatpants|track pants|joggers/,
  /leggings/,
  /pants|trousers/,
  /skirt/,
  /shorts/,
  /sneaker|trainer/,
  /boot/,
  /loafer/,
  /heels?|slingback/,
  /sandal/,
  /\bflats?\b/,
  /handbag|shoulder bag|crescent bag/,
  /tote/,
  /backpack/,
  /dress/,
  /jumpsuit/,
  /sunglasses/,
  /earrings|hoops/,
  /necklace/,
  /scarf/,
  /\b(?:hat|cap)\b/,
  /\bwatch\b/,
  /\bbelt\b/,
]
// Renaming a basic to a nickname should not hide its selected garment type.
// An explicit change of type or category always takes priority.
const originals = new Map([...freshData().items, ...examples].map((p) => [p.id, p]))
function kind(p: Piece) {
  const name = p.name.toLowerCase()
  const named = kindNames.findIndex((r) => r.test(name))
  if (named >= 0 || !p.template || !name.trim()) return named
  const source = originals.get(p.template)
  return source?.category === p.category
    ? kindNames.findIndex((r) => r.test(source.name.toLowerCase()))
    : -1
}
export function sameType(a: Piece, b: Piece) {
  const first = kind(a)
  return a.category === b.category && first >= 0 && first === kind(b)
}
export function sameTypeAndColor(a: Piece, b: Piece) {
  return equal(a.color, b.color) && sameType(a, b)
}
const illustrated = (p: Piece) => !!p.template && !p.photo
function features(p: Piece) {
  // Illustrations show a general type, never what the owner’s garment looks like.
  if (illustrated(p)) return
  return p.visual ?? (isPersonal(p) ? undefined : references[p.id])
}
function similarity(a: Piece, b: Piece) {
  const x = features(a),
    y = features(b)
  if (!x || !y || x.length !== y.length)
    return a.photo && a.photo === b.photo && a.category === b.category ? 1 : 0
  let xy = 0,
    xx = 0,
    yy = 0
  for (let i = 0; i < x.length; i++) {
    xy += x[i] * y[i]
    xx += x[i] * x[i]
    yy += y[i] * y[i]
  }
  return xy / Math.sqrt(xx * yy || 1)
}
export function similarTo(candidate: Piece, wardrobe: Piece[]): Comparison[] {
  const candidateKind = kind(candidate)
  const featureCount = features(candidate)?.length
  const knit = /\b(cardigan|sweater|jumper|pullover)\b/i
  return wardrobe
    .flatMap((piece) => {
      const sim = similarity(candidate, piece)
      if (piece.category !== candidate.category && sim < 0.982) return []
      const color = equal(candidate.color, piece.color),
        material = equal(candidate.material, piece.material)
      const type = candidateKind >= 0 && candidateKind === kind(piece)
      const sameName = equal(candidate.name, piece.name)
      const sameKnitColor = color && knit.test(candidate.name) && knit.test(piece.name)
      if (!(
        sim >= 0.9 ||
        type ||
        sameKnitColor ||
        sameName ||
        (color && (sim >= 0.85 || (material && (!sim || sim >= 0.8)))) ||
        (sim >= 0.88 && material)
      ))
        return []
      let reason = 'Same name'
      if (sim >= 0.98) reason = 'Very close visual match'
      else if (type && color) reason = 'Same type and color'
      else if (type) reason = candidate.color && piece.color ? 'Same type, different color' : 'Same type'
      else if (sameKnitColor && sim < 0.85) reason = 'Knitwear in the same color'
      else if (color && material) reason = 'Same color and fabric'
      else if (color) reason = sim >= 0.85 ? 'Similar color and cut' : 'Same color'
      else if (sim >= 0.88) reason = material ? 'Similar shape and fabric' : 'Similar shape'
      // Same color and fabric alone can surface a possible match, but cannot
      // make a black cotton tee the visual equivalent of a black cotton hoodie.
      const compared = featureCount && featureCount === features(piece)?.length
      const corroborated = compared
        ? sim >= 0.8
        : color ||
          material ||
          (!illustrated(piece) && !illustrated(candidate) && piece.style === candidate.style) ||
          (hasButtons(candidate) && hasButtons(piece))
      // Prioritize an owned item of the requested type and color over a loose
      // visual resemblance. Only actual photos can establish a visual duplicate.
      const priority = sim >= 0.98 ? 2 : type && color && corroborated ? 1 : 0
      const score =
        priority +
        sim +
        (type ? 0.075 : 0) +
        (color ? 0.085 : 0) +
        (material ? 0.02 : 0) +
        (sameName ? 0.03 : 0)
      const comparable =
        piece.category === candidate.category &&
        ((corroborated && (type || sameKnitColor)) ||
          sim >= 0.9 ||
          (sim >= 0.85 && color) ||
          (sim >= 0.88 && material))
      return [{ piece, score, reason, visual: sim, comparable }]
    })
    .sort((a, b) => b.score - a.score)
}

const quiet =
  /^(black|charcoal|white|ecru|ivory|grey|gray|cream|beige|tan|taupe|camel|brown|navy|gold|silver)$/i
const easyDenim = (p: Piece) => /denim/i.test(p.material) && /blue/i.test(p.color)
const tone = (p: Piece) => quiet.test(p.color.trim()) || easyDenim(p)
const formal = (p: Piece) =>
  p.style === 'Elegant' || /heels|silk|satin|blazer/i.test(p.name + ' ' + p.material)
const athletic = (p: Piece) => /sweatpants|leggings|track pants|gym|running shorts/i.test(p.name)
function clash(a: Piece, b: Piece) {
  if ((formal(a) && athletic(b)) || (formal(b) && athletic(a))) return true
  const thick = /sweater|cardigan|jumper|hoodie/i
  const fitted = /blazer|fitted jacket/i
  if ((thick.test(a.name) && fitted.test(b.name)) || (thick.test(b.name) && fitted.test(a.name)))
    return true
  const loud = /^(red|pink|purple|yellow|orange|green|lavender|mint)$/i
  return loud.test(a.color) && loud.test(b.color) && !equal(a.color, b.color)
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
  // The sample suede jacket has a tee in its photo. It occupies both slots.
  if (a.id === 'suede' && ['Tops', 'Dresses'].includes(b.category)) return false
  if (b.id === 'suede' && ['Tops', 'Dresses'].includes(a.category)) return false
  return pairable[a.category].includes(b.category) && !clash(a, b)
}
function preferences(data: Data) {
  const votes = new Map<string, number>()
  for (const [ids, value] of Object.entries(data.ratings)) {
    for (const id of new Set(ids.split('|'))) votes.set(id, (votes.get(id) ?? 0) + value)
  }
  const saved = new Set(data.saved.flatMap((look) => look.ids))
  return (piece: Piece) =>
    (piece.style === data.preference ? 1.5 : 0) +
    Math.min(2, Math.max(-2, votes.get(piece.id) ?? 0)) +
    (saved.has(piece.id) ? 0.6 : 0)
}

function match(candidate: Piece, piece: Piece, preference: number): Relation[] {
  if (piece.laundry || !compatible(candidate, piece)) return []
  const tonal = equal(candidate.color, piece.color),
    neutral = tone(piece)
  const shared = candidate.style === piece.style
  const hue = piece.color.toLowerCase(),
    base = candidate.color.toLowerCase()
  const reason = tonal
    ? 'Repeats the ' + hue + ' for a tonal look.'
    : easyDenim(piece)
      ? 'Blue denim keeps the look casual.'
      : /loafers|heels/i.test(piece.name) && !formal(candidate)
        ? 'Dresses up the ' + candidate.name.toLowerCase() + '.'
        : /sneaker/i.test(piece.name)
          ? 'Keeps the outfit relaxed for walking.'
          : /trousers/i.test(piece.name)
            ? 'A tailored cut adds structure.'
            : /trench/i.test(piece.name)
              ? 'A longer layer ties the outfit together.'
              : neutral && base
                ? piece.color + ' works as a neutral alongside ' + base + '.'
                : shared
                  ? 'Both pieces have a ' + piece.style.toLowerCase() + ' feel.'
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
    focus: /jeans|tee|sneakers|sunglasses|crescent/i,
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
  { occasion: 'Travel', preferred: ['Sporty', 'Casual'], focus: /sneakers|trousers|tee|tote|cardigan/i },
]
function tipFor(candidate: Piece, rest: Piece[]) {
  const anchor = rest.find((p) => p.category === 'Bottoms' || p.category === 'Dresses') ?? rest[0]
  const finish =
    rest.find((p) => p !== anchor && p.category === 'Shoes') ??
    rest.find((p) => p !== anchor && p.category === 'Bags')
  if (hasButtons(candidate) && /cardigan/i.test(candidate.name) && anchor.category === 'Bottoms')
    return (
      'Button the cardigan halfway and leave the hem loose over the ' + anchor.name.toLowerCase() + '.'
    )
  if (/button-down|blouse|oxford/i.test(candidate.name) && anchor.category === 'Bottoms')
    return (
      'Tuck the front of the shirt into the ' + anchor.name.toLowerCase() + ' and roll up the cuffs.'
    )
  if (/jacket/i.test(candidate.name) && rest.some((p) => p.category === 'Tops'))
    return (
      'Wear the jacket open to show the ' +
      rest.find((p) => p.category === 'Tops')!.name.toLowerCase() +
      ' underneath.'
    )
  return (
    'Wear the ' +
    candidate.name.toLowerCase() +
    ' with the ' +
    anchor.name.toLowerCase() +
    (finish ? ' and ' + finish.name.toLowerCase() : '') +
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

// Compare the handful of proposed outfits, never every pair of wardrobe items.
// Accessories, bags and reuploads of the same photo do not create extra looks.
function samePiece(a: Piece, b: Piece) {
  if (a.category !== b.category) return false
  if (a.id === b.id || (a.photo && a.photo === b.photo)) return true
  return equal(a.color, b.color) && similarity(a, b) >= 0.98
}

function ideasFor(candidate: Piece, byCategory: Map<Category, Relation[]>, pinned?: Piece) {
  const ideas: Idea[] = []
  const bases: Piece[][] = []
  const usage = new Map<string, number>()
  for (const { occasion, preferred, focus } of themes) {
    const picked = [candidate]
    if (pinned) picked.push(pinned)
    const has = (c: Category) => picked.some((p) => p.category === c)
    const choose = (cat: Category) => {
      if (has(cat)) return
      let best: Piece | undefined
      let high = -Infinity
      for (const { piece, score } of byCategory.get(cat) ?? []) {
        const rank =
          score +
          (preferred.includes(piece.style) ? 3 : 0) +
          (focus.test(piece.name + ' ' + piece.material) ? 4 : 0) -
          (usage.get(piece.id) ?? 0) * 4
        if (rank <= high || picked.some((p) => !compatible(p, piece))) continue
        best = piece
        high = rank
      }
      if (best) picked.push(best)
    }
    const dress =
      !has('Tops') &&
      !has('Bottoms') &&
      !picked.some((p) => p.id === 'suede') &&
      (['Date night', 'Evening'].includes(occasion) ||
        !byCategory.has('Tops') ||
        !byCategory.has('Bottoms'))
    if (dress) choose('Dresses')
    if (!has('Dresses')) {
      if (!picked.some((p) => p.id === 'suede')) choose('Tops')
      choose('Bottoms')
    }
    if (!hasOutfitBase(picked)) continue
    choose('Shoes')
    choose('Bags')
    choose('Accessories')
    if (picked.length < 2) continue
    const base = picked.filter((p) => p.category !== 'Bags' && p.category !== 'Accessories')
    if (
      bases.some(
        (prev) => prev.length === base.length && base.every((p) => prev.some((q) => samePiece(p, q))),
      )
    )
      continue
    bases.push(base)
    ideas.push({ occasion, items: picked, tip: tipFor(candidate, picked.slice(1)) })
    for (const p of picked) usage.set(p.id, (usage.get(p.id) ?? 0) + 1)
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
  const material = candidate.material.trim().toLowerCase()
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
    const hue = equal(color, piece.color)
    const detail = buttons
      ? hasButtons(piece)
      : material
        ? equal(material, piece.material)
        : piece.style === candidate.style
    const wanted = focus === 'both' ? hue && detail : focus === 'color' ? hue : detail
    const covered = byPiece.get(piece.id) ?? 0
    const sameKind = candidateKind >= 0 && candidateKind === kind(piece)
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
  if (close) {
    const { piece } = best ?? close
    const note = piece.laundry ? ' It’s currently in the laundry.' : ''
    return answer(
      piece.category === candidate.category ? 'Probably skip' : 'Think twice',
      'There’s a very close visual match.',
      'Compare it with your ' + piece.name.toLowerCase() + ' before buying.' + note,
    )
  }
  const missing = 'Need more information'
  if (!wardrobe.some((p) => p.category === candidate.category)) {
    return answer(
      missing,
      'No ' + candidate.category.toLowerCase() + ' to compare yet.',
      'Add a piece you own in this category so we can check for similar items.',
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
    const listed = comparisons.find(
      ({ piece, hue, sameKind }) => illustrated(piece) && !piece.laundry && hue && sameKind,
    )
    if (listed) {
      return answer(
        missing,
        'Same type and color as a piece you own.',
        'Compare the fit and fabric with your ' + listed.piece.name.toLowerCase() + ' before buying.',
      )
    }
    return answer(
      missing,
      coverage.rows.length ? 'A promising start.' : 'No outfit to compare yet.',
      wardrobeHint([candidate, ...wardrobe]) ??
        'Add a few pieces you wear together to check more combinations.',
    )
  }
  if (!color && !material && !candidate.visual?.length && candidateKind < 0) {
    return answer(
      missing,
      'What kind of piece is this?',
      'Add a specific name and color to make it easier to find similar pieces.',
    )
  }
  if (!similar.length) {
    const interest =
      !color || focus === 'both'
        ? 'Try your favorite outfit before deciding.'
        : focus === 'color'
          ? 'See how the ' + color + ' works with your usual pieces.'
          : 'Check the ' + (material ? 'product label' : 'style') + ' in person.'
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
      'They share some details. We couldn’t verify a swap in these outfits.',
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
    (best.hue && (best.visual >= 0.9 || (sameKind && best.detail && !!material && best.visual >= 0.85)))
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
  return answer(verdict, headline, reason + 'Compare ' + difference + ' before you decide.')
}

export function checkPurchase(candidate: Piece, data: Data, wardrobe: Piece[]) {
  const items = [...new Map(wardrobe.map((p) => [p.id, p])).values()]
  const similar = similarTo(candidate, items)
  const similarIds = new Set(similar.map((m) => m.piece.id))
  const preference = preferences(data)
  const matches = items
    .filter((p) => p.id !== candidate.id && !similarIds.has(p.id))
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
  const ideas = ideasFor(candidate, byCategory)
  // Vary the first row so it shows how pieces across different categories work together.
  const order = pairable[candidate.category]
  const first = order.map((cat) => byCategory.get(cat)?.[0]).filter((m): m is Relation => !!m)
  const pairs = [...first, ...matches.filter((m) => !first.includes(m))]
  function withMatch(piece: Piece) {
    const pinned = byId.get(piece.id)
    if (!pinned || piece.laundry) return
    return (
      ideas.find((i) => i.items.some((p) => p.id === pinned.id)) ??
      ideasFor(candidate, byCategory, pinned)[0]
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
    return { occasion, items, tip: tipFor(candidate, items.slice(1)) }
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
