import { shoeDifference } from './footwear.ts'
import { visualMatch } from './appearance.ts'
import { differentType, sameColor, sameTypeAndColor } from './purchase.ts'
import { isPersonal, type Piece } from './stylist.ts'

// Prompt only on a strong match. A store garment resembling a wardrobe
// basic is not proof of a duplicate, and two similar pieces may be intentional.
export function purchaseMatch(candidate: Piece, wardrobe: Piece[]): Piece | undefined {
  const others = wardrobe.filter((p) => p.id !== candidate.id && isPersonal(p))
  if (candidate.photo) {
    const identical = others.find((piece) => piece.photo === candidate.photo)
    if (identical) return identical
    let best: Piece | undefined
    let highest = 0
    for (const p of others) {
      if (!p.photo || shoeDifference(candidate, p)) continue
      const { similarity, detailed } = visualMatch(candidate, p)
      if (similarity >= (detailed ? 0.995 : 0.999) && similarity > highest) {
        highest = similarity
        best = p
      }
    }
    if (best) return best
  }
  if (candidate.template) {
    const same = others.find(
      (p) =>
        !p.photo &&
        p.template === candidate.template &&
        !differentType(p, candidate) &&
        sameColor(p, candidate) &&
        !shoeDifference(candidate, p),
    )
    if (same) return same
  }
  // When only one side has a photo we can compare its labels, not its pixels.
  return others.find((p) => !!p.photo !== !!candidate.photo && sameTypeAndColor(p, candidate))
}

export function matchDetails(candidate: Piece, owned: Piece) {
  if (candidate.photo && owned.photo) return 'These photos look very similar. Is this a separate item?'
  if (candidate.photo || owned.photo)
    return 'The type and color match. One image is an illustration, so check the details before adding another.'
  return 'Both use the same reference image and color. They might be different pieces.'
}
