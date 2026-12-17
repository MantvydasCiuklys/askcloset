import type { BatchPhoto, Capture } from './capture'
import type { Piece } from './stylist'
import { matchingBasic } from './basicPhotos.ts'
import { visualMatch } from './appearance.ts'

// This choice lives on the temporary capture so a manual label edit keeps it.
// Only the Piece is ever saved. A new crop gets a fresh duplicate check.
type ReviewPhoto = BatchPhoto & {
  // A deliberate skip is different from a missing label or an uncertain cutout
  // the app left unchecked. Neither the queue nor retry should undo that choice.
  skipped?: boolean
  capture?: Capture & { acceptedDuplicate?: string }
}

function sourceOf(capture: Capture) {
  return capture.crop?.image ?? capture.original
}

function content(uri?: string) {
  if (!uri?.startsWith('data:image/')) return
  const comma = uri.indexOf(',')
  if (comma !== -1 && comma + 1 < uri.length) return uri
}

export type SimilarPhoto = { piece: Piece; index?: number }

// After a restart a saved photo may only have a storage id. Compare the
// complete, unscaled signature in that case, never a cosine threshold. Two
// different cuts of a photo can be very close without being duplicates.
function signature(piece: Piece) {
  const vector = piece.visual
  if (!piece.photo || !vector?.some(Boolean) || !vector.every(Number.isFinite)) return
  return (piece.appearance ?? '') + ':' + vector.join(',')
}

// Selection changes rebuild the list of eligible photos but leave the pieces
// intact. Reuse those comparisons until either photo is edited or released.
const scores = new WeakMap<Piece, WeakMap<Piece, number>>()

// Similarity is a prompt to compare, never evidence of an identical upload.
// Keep only the closest photo. A tie favors a piece already in the wardrobe.
function closest(piece: Piece, previous: SimilarPhoto[]) {
  if (!piece.visual?.length || !piece.name.trim()) return
  let compared = scores.get(piece)
  if (!compared) {
    compared = new WeakMap()
    scores.set(piece, compared)
  }
  let best: SimilarPhoto | undefined
  let highest = 0
  for (const candidate of previous) {
    let score = compared.get(candidate.piece)
    if (score === undefined) {
      const { similarity, detailed } = visualMatch(piece, candidate.piece)
      score = similarity >= (detailed ? 0.98 : 0.995) ? similarity : 0
      compared.set(candidate.piece, score)
    }
    if (score > highest) {
      highest = score
      best = candidate
      if (highest === 1) break
    }
  }
  return best
}

export function reviewBatch(
  photos: ReviewPhoto[],
  owned: Piece[],
  cachedPhoto?: (id: string) => string | undefined,
) {
  const images = new Map<string, string>()
  const signatures = new Map<string, string>()
  const previous: SimilarPhoto[] = []

  function remember(piece: Piece, label: string, source?: string) {
    const image = content(piece.photo) ?? (piece.photo && content(cachedPhoto?.(piece.photo)))
    const input = content(source)
    const key = signature(piece)
    const prior =
      (image && images.get(image)) || (input && images.get(input)) || (key && signatures.get(key))
    // Keep the first occurrence and prefer exact pixels over a signature.
    if (image && !images.has(image)) images.set(image, label)
    if (input && !images.has(input)) images.set(input, label)
    if (key && !signatures.has(key)) signatures.set(key, label)
    return prior
  }

  for (const piece of owned) {
    remember(piece, piece.name + ' in your wardrobe')
    if (piece.visual?.length) previous.push({ piece })
  }
  return photos.map(({ capture, included, replaceId, skipped }, index) => {
    const duplicate = capture && remember(capture.piece, 'item ' + (index + 1), sourceOf(capture))
    const approved = !!capture?.acceptedDuplicate && capture.acceptedDuplicate === sourceOf(capture)
    const match = capture && matchingBasic(capture.piece, owned)
    const selected = !!(included && (!duplicate || approved) && capture?.piece.name.trim())
    const updating = selected && !!match && match.id === replaceId
    const safe = capture && (!capture.cutoutOnly || !!capture.cutout)
    const similar = safe && !duplicate ? closest(capture.piece, previous) : undefined
    if (safe && selected && !duplicate && capture.piece.visual?.length) {
      previous.push({ piece: capture.piece, index })
    }
    const unlabelled = !!capture && !capture.piece.name.trim()
    const review =
      !!capture &&
      !duplicate &&
      !skipped &&
      (unlabelled ||
        !safe ||
        (capture.reviewCrop && !selected) ||
        !!capture.piece.tagSuggestion ||
        !!capture.upright ||
        (!!similar && !approved))
    // An unnamed shot may already have a hand-picked color, crop or category
    // when the person used Take another. Keep that work out of automatic retry.
    const retryable =
      review && unlabelled && capture.issue === 'service' && !!capture.size && !capture.edits
    return {
      capture,
      duplicate,
      similar,
      included: selected,
      skipped,
      match,
      updating,
      review,
      retryable,
    }
  })
}

export type ReviewedPhoto = ReturnType<typeof reviewBatch>[number]

export function togglePhoto(
  photos: ReviewPhoto[],
  index: number,
  reviewed: ReviewedPhoto,
  include = !reviewed.included,
) {
  const { capture, duplicate, similar } = reviewed
  if (!capture) return photos
  // Loading the comparison thumbnail can make a previously uncached exact
  // photo available. A deliberate “Keep both” should survive the next edit.
  const acceptedDuplicate = include && (duplicate || similar) ? sourceOf(capture) : undefined
  return photos.map((photo, i) =>
    i === index
      ? {
          ...photo,
          included: include,
          skipped: !include,
          replaceId: include ? photo.replaceId : undefined,
          capture: { ...capture, acceptedDuplicate },
        }
      : photo,
  )
}

// The editor explicitly offers Keep or Skip for an unchecked piece. A label
// correction can also confirm a pair the user just saw side by side. A new
// crop must still pass duplicate detection before it enters the wardrobe.
export function keepEditedPhoto(
  reviewed: ReviewedPhoto,
  capture: Capture,
  replaceId?: string,
): ReviewPhoto {
  const input = sourceOf(capture)
  const same =
    reviewed.capture &&
    sourceOf(reviewed.capture) === input &&
    reviewed.capture.cutout === capture.cutout
  const acceptedDuplicate = same && (reviewed.duplicate || reviewed.similar) ? input : undefined
  return {
    capture: { ...capture, reviewCrop: undefined, upright: undefined, acceptedDuplicate },
    included: true,
    replaceId,
  }
}

// Only one photo can take the place of a given reference in a batch.
export function chooseReplacement(photos: BatchPhoto[], index: number, id: string) {
  return photos.map((photo, i) => {
    if (i === index) return { ...photo, replaceId: photo.replaceId === id ? undefined : id }
    return photo.replaceId === id ? { ...photo, replaceId: undefined } : photo
  })
}
