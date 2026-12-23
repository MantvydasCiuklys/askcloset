import { basicCatalog } from './basics.ts'
import { describeTyped, describedPiece } from './describeFind.ts'
import type { Piece } from './stylist.ts'

// Recompute suggestions while typing, but explicit edits always win.
export function describeItem(id: string, name: string, edits: Partial<Piece>): Piece {
  const hints = describeTyped(name, edits.category)
  const basic = edits.template
    ? basicCatalog.find((item) => item.template === edits.template)
    : hints.basic
  const color = hints.color ?? ''
  const material = hints.material ?? ''
  const category = /\b(hat|cap|necklace|ring|belt|scarf|watch)\b/i.test(name) ? 'Accessories' : 'Tops'
  const suggestion: Piece = basic
    ? describedPiece(basic, color, id, material)
    : { id, name, category, color, material, style: 'Casual' }
  return { ...suggestion, name, ...edits }
}
