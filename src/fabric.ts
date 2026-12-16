import type { Piece } from './stylist.ts'

// A photo can suggest a texture. Composition needs a label or the owner's
// confirmation before it can influence purchase advice, outfits or feedback.
export function knownFabric(p: Piece) {
  return p.materialEstimated ? '' : p.material
}

export function fabricLabel(p: Piece) {
  return p.materialEstimated && p.material ? p.material + ' (estimate)' : p.material
}
