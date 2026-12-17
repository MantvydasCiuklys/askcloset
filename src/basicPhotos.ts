import { basicCatalog, basicName } from './basics.ts'
import { sameTypeAndColor } from './purchase.ts'
import type { Piece } from './stylist.ts'

// Offer an existing basic only if the suggestion is unambiguous. The user
// still chooses whether they're photographing that piece or a second one.
export function matchingBasic(photo: Piece, owned: Piece[]) {
  if (!photo.photo || !photo.name.trim()) return
  const matches = owned.filter((p) => p.template && !p.photo && sameTypeAndColor(p, photo))
  if (matches.length === 1) return matches[0]
}

// The old label is often a placeholder. Let the owner apply the new photo's
// description explicitly. Keep nicknames, care-label details and preferences.
export function detectedLabels(basic: Piece, photo: Piece) {
  const shape = basicCatalog.find((b) => b.template === basic.template)
  if (!shape || !photo.photo || !photo.name.trim() || sameTypeAndColor(basic, photo)) return
  const rename = basic.name === basicName(shape, basic.color)
  const patch = {
    ...(rename ? { name: photo.name } : {}),
    category: photo.category,
    color: photo.color.trim() || basic.color,
    buttonFront: photo.buttonFront,
  }
  if (
    patch.category === basic.category &&
    patch.color === basic.color &&
    patch.buttonFront === basic.buttonFront &&
    (!patch.name || patch.name === basic.name)
  )
    return
  return patch
}

export function photoForBasic(basic: Piece, photo: Piece): Piece {
  return {
    ...basic,
    template: undefined,
    photo: photo.photo,
    visual: photo.visual,
    appearance: photo.appearance,
    material: basic.material || photo.material,
    materialEstimated: basic.material ? basic.materialEstimated : photo.materialEstimated,
  }
}

export function applyImport(items: Piece[], incoming: Piece[]) {
  const updates = new Map(incoming.map((p) => [p.id, p]))
  const existing = items.map((p) => {
    const next = updates.get(p.id)
    updates.delete(p.id)
    return next ?? p
  })
  return { items: [...updates.values(), ...existing], added: updates.size }
}
