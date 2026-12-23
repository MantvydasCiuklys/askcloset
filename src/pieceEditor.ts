import { batchPhotos, type BatchPhoto, type Capture } from './capture'
import { basicCatalog, basicName } from './basics'
import { describeFind } from './describeFind'
import type { Size } from './cropGeometry'
import type { RecoveredSelection } from './pickerRecovery'
import type { Piece } from './stylist'

export type EditorProps = {
  recovered?: RecoveredSelection
  guest?: boolean
  item?: Piece
  onBatch?: (pieces: Piece[]) => void
  owned?: Piece[]
  startCrop?: boolean
  // Analyzes the photo of a shopping check once more.
  recheck?: () => void
  startWith?: 'single' | 'flat' | 'outfit' | 'list'
  basics?: () => void
  video?: () => void
  replace?: Piece
} & (
  | { check: Capture; on: (p: Piece, revised: Capture) => void }
  | { check?: undefined; on: (p: Piece) => void }
)

// A retry may turn one photo into several pieces, shifting all later indices.
// Keep every other row untouched, including manual edits and skip decisions.
export function recheckedBatch(photos: BatchPhoto[], photo: Capture, result: Capture) {
  const index = photos.findIndex((row) => row.capture === photo)
  if (index < 0 || result.issue === 'service') return photos
  const next = photos.slice()
  if (result.issue || (photo.cutoutOnly && !result.cutoutOnly)) {
    // A detected person must still be cropped, even after an inconclusive retry.
    next[index] = {
      ...next[index],
      capture: { ...photo, issue: 'unclear', cutoutOnly: photo.cutoutOnly || result.cutoutOnly },
    }
  } else next.splice(index, 1, ...batchPhotos(result))
  return next
}

export function confirmedPiece(draft: Piece): Piece {
  return {
    ...draft,
    tagSuggestion: undefined,
    name: draft.name.trim(),
    color: draft.color.trim(),
    material: draft.material.trim(),
    note: draft.note?.trim() || undefined,
  }
}

// A basic still using its generated name follows a new color or reference.
export function renamedBasic(piece: Piece, item?: Piece): Piece {
  if (
    item?.template &&
    item.name === piece.name &&
    piece.color &&
    (piece.color !== item.color || piece.template !== item.template)
  ) {
    const old = basicCatalog.find((b) => b.template === item.template)
    const next = basicCatalog.find((b) => b.template === piece.template)
    if (next && old && item.name === basicName(old, item.color))
      return { ...piece, name: basicName(next, piece.color) }
    // "Black hoodie" only follows the color. Its picture says less than its name.
    const kind = next === old && describeFind(item.name, item.category).kind
    if (kind && item.name === item.color + ' ' + kind)
      return { ...piece, name: piece.color + ' ' + kind }
  }
  return piece
}

// Cropping another piece starts from the whole original with blank details.
export function uncroppedPhoto(photo: Capture & { size: Size }) {
  return {
    ...photo,
    crop: undefined,
    edits: undefined,
    upright: undefined,
    orientationSet: undefined,
    piece: {
      id: photo.piece.id,
      name: '',
      category: 'Tops' as const,
      color: '',
      material: '',
      style: 'Casual' as const,
      photo: photo.original,
    },
  }
}
