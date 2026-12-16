import { knownFabric } from './fabric.ts'
import { photoShade } from './appearance.ts'
import { hasButtons, wardrobeGap, type Category, type Piece } from './stylist.ts'
import { sameColor, type Coverage, type Decision, type Focus } from './purchase.ts'

type Advice = Decision & { pick?: { category?: Category; label: string } }

const items: Record<Category, string> = {
  Tops: 'a top',
  Bottoms: 'bottoms',
  Shoes: 'shoes',
  Dresses: 'a dress',
  Outerwear: 'outerwear',
  Bags: 'a bag',
  Accessories: 'an accessory',
}

const fabric = (piece: Piece) => knownFabric(piece).trim().toLowerCase()
const color = (piece: Piece) => piece.color.trim().toLowerCase()
const sweater = (piece: Piece) => /\b(sweater|pullover|jumper)\b/i.test(piece.name)

// Two identical tags can hide a visible difference. Only describe what the
// photos show, since exposure and store lighting can shift the apparent shade.
function shadeNote(candidate: Piece, piece: Piece) {
  if (!sameColor(candidate, piece)) return
  const a = photoShade(candidate)
  const b = photoShade(piece)
  if (!a || !b) return
  const changes = a.map((channel, i) => channel - b[i])
  const low = Math.min(...changes),
    high = Math.max(...changes)
  if (Math.max(-low, high) < 32) return
  const difference = low >= -8 ? 'lighter' : high <= 8 ? 'darker' : 'different'
  return 'The store photo looks ' + difference + '. Compare the shades in daylight.'
}

// Only describe a swap once the outfit engine has verified it. A shared role
// in an outfit doesn't tell us whether the details the shopper likes match.
export function describeSwap(candidate: Piece, piece: Piece, sample: boolean, focus: Focus = 'both') {
  const name = piece.name.toLowerCase()
  const intro = (sample ? 'Try the sample ' : 'Try your ') + name + '. '
  const hue = color(candidate)
  const other = color(piece)
  const same = sameColor(candidate, piece)
  const note = shadeNote(candidate, piece)
  if (note && focus === 'color') return intro + note
  const shade =
    note ||
    (same
      ? 'Both are ' + hue + '.'
      : hue && other
        ? 'The color changes from ' + hue + ' to ' + other + '.'
        : 'Compare the colors in daylight.')
  const material = fabric(candidate)
  const replacement = fabric(piece)
  if (hasButtons(candidate)) {
    if (hasButtons(piece)) {
      if (focus === 'color') return intro + shade
      return intro + (same && !note ? 'Both are ' + hue + ' and button up.' : 'Both button up. ' + shade)
    }
    if (/\bcardigan\b/i.test(candidate.name) && sweater(piece)) {
      if (note) return 'The cardigan’s buttons let you wear it open. ' + note
      const match = same && !sample ? 'Your ' + name + ' matches the color.' : intro + shade
      return match + ' The cardigan’s buttons let you wear it open.'
    }
    return intro + shade + ' Check the button front before deciding.'
  }
  if (focus === 'color') return intro + shade
  if (material) {
    if (focus === 'both' && hue && other && !same && replacement && material !== replacement)
      return intro + 'You’ll go from ' + hue + ' ' + material + ' to ' + other + ' ' + replacement + '.'
    const detail = !replacement
      ? 'Check the label for ' + material + '.'
      : material === replacement
        ? 'Both are tagged as ' + material + '.'
        : 'The material changes from ' + material + ' to ' + replacement + '.'
    return intro + (focus === 'both' ? shade + ' ' : '') + detail
  }
  if (candidate.style === 'Any style' || piece.style === 'Any style') return intro + shade
  const style =
    candidate.style === piece.style
      ? 'Both are tagged as ' + candidate.style.toLowerCase() + '.'
      : 'The style changes from ' +
        candidate.style.toLowerCase() +
        ' to ' +
        piece.style.toLowerCase() +
        '.'
  return intro + (focus === 'both' ? shade + ' ' : '') + style
}

// Shopper-facing copy respects which wardrobe was checked. The sample
// wardrobe can demonstrate a swap, but cannot justify a personal purchase.
export function findAdvice(
  candidate: Piece,
  wardrobe: Piece[],
  sample: boolean,
  coverage: Coverage,
  decision: Decision,
  focus: Focus,
  topPair?: Piece,
  similar?: { piece: Piece; visual: number },
): Advice {
  const count = coverage.complete
  const { alternative, covered } = decision
  if (candidate.tagSuggestion) return decision
  if (
    !sample &&
    focus === 'color' &&
    alternative &&
    covered &&
    decision.verdict !== 'Need more information' &&
    similar &&
    similar.visual < 0.98
  ) {
    const note = shadeNote(candidate, alternative)
    if (note)
      return { ...decision, explanation: 'Try your ' + alternative.name.toLowerCase() + '. ' + note }
  }
  if (sample && similar && similar.visual >= 0.98 && !alternative)
    return {
      ...decision,
      headline: 'A close visual match.',
      explanation:
        'The photo resembles the sample ' +
        similar.piece.name.toLowerCase() +
        (similar.piece.laundry
          ? '. It’s in the laundry.'
          : '. Check the details. We couldn’t verify an outfit swap.'),
    }
  // Keep personal recommendations, close-photo warnings and laundry notices
  // intact. Only clarify the generic fallback when the chosen detail differs.
  if (alternative && covered && (sample || decision.fallbackSwap)) {
    const looks = count === covered ? 'all ' + count : covered + ' of ' + count
    const hue = color(candidate)
    const same = sameColor(candidate, alternative)
    const buttoned = hasButtons(candidate) && hasButtons(alternative)
    if (focus === 'both' && buttoned && !same && hue && color(alternative)) {
      const other = coverage.rows
        .flatMap((r) => (r.complete ? r.alternatives : []))
        .find(
          (p) => sameColor(candidate, p) && !hasButtons(p) && (p.buttonFront === false || sweater(p)),
        )
      if (other)
        return {
          ...decision,
          headline: 'Each matches one detail.',
          explanation:
            (sample ? 'The sample ' : 'Your ') +
            other.name.toLowerCase() +
            ' matches the color. The ' +
            color(alternative) +
            ' ' +
            (/\bcardigan\b/i.test(alternative.name) ? 'cardigan' : 'piece') +
            ' buttons up. The store piece combines ' +
            hue +
            ' and buttons.',
        }
    }
    const subject =
      focus === 'color' && same
        ? hue[0].toUpperCase() + hue.slice(1)
        : focus === 'feature' && buttoned
          ? 'Buttons'
          : 'A swap'
    return {
      ...decision,
      headline: count === 1 ? 'One possible swap.' : subject + ' in ' + looks + ' looks.',
      explanation: describeSwap(candidate, alternative, sample, focus),
    }
  }
  if (sample) {
    const n = count + (count === 1 ? ' sample outfit.' : ' sample outfits.')
    const headline = count
      ? 'This works in ' + n
      : similar
        ? 'A similar sample piece.'
        : 'Try the sample wardrobe.'
    const explanation = count
      ? (similar
          ? 'We found a similar sample piece, but it doesn’t work in these outfits.'
          : 'No close match in the sample wardrobe.') + ' Check your own clothes before buying.'
      : 'This preview uses the sample wardrobe. Add your clothes for a personal check.'
    return { ...decision, headline, explanation }
  }
  if (decision.verdict !== 'Need more information' || !wardrobe.length) return decision
  const category = candidate.category
  const canCompare = !!similar || wardrobe.some((p) => p.category === category)
  if (!canCompare && (count > 0 || !topPair))
    return {
      ...decision,
      headline:
        count > 1
          ? 'It works in ' + count + ' outfits.'
          : count
            ? 'One outfit with your clothes.'
            : decision.headline,
      explanation: count
        ? 'You haven’t added any ' + category.toLowerCase() + ' to compare yet.'
        : 'Check for a similar piece before buying.',
      pick: { category, label: 'Pick ' + items[category] + ' to compare' },
    }
  if (count)
    return count === 1 && !similar ? { ...decision, pick: { label: 'Pick more basics' } } : decision
  // With a small closet, a good pair is already useful even when there
  // aren't enough categories to make a complete outfit or suggest a swap.
  const pinned = topPair ? [candidate.id, topPair.id] : [candidate.id]
  const gap = wardrobeGap([candidate, ...wardrobe], pinned)
  const pick = gap?.laundry
    ? undefined
    : gap?.category
      ? { category: gap.category, label: 'Pick ' + items[gap.category] + ' you own' }
      : { label: 'Pick more basics' }
  if (topPair && !similar) {
    return {
      ...decision,
      headline: 'Try these together.',
      explanation: gap?.hint ?? 'Try another piece with this pairing to build a full outfit.',
      pick,
    }
  }
  return { ...decision, pick }
}
