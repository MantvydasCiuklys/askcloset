import type { BatchPhoto, Capture } from './capture'
import type { Piece } from './stylist'
import { matchingBasic } from './basicPhotos.ts'

// This choice lives on the temporary capture so a manual label edit keeps it.
// Only the Piece is ever saved. A new crop gets a fresh duplicate check.
type ReviewPhoto = BatchPhoto & {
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

function visualKey(piece: Piece) {
  const v = piece.visual
  if (v?.length && v.every(Number.isFinite)) return v.join(',')
}

export function reviewBatch(
  photos: ReviewPhoto[],
  owned: Piece[],
  cachedPhoto?: (id: string) => string | undefined,
) {
  const images = new Map<string, string>()
  const features = new Map<string, string>()

  function remember(piece: Piece, label: string, source?: string) {
    const image = content(piece.photo) ?? (piece.photo && content(cachedPhoto?.(piece.photo)))
    const input = content(source)
    const visual = visualKey(piece)
    const prior =
      (image && images.get(image)) || (input && images.get(input)) || (visual && features.get(visual))
    // Both indexes retain the first occurrence, with owned photos indexed first.
    if (image && !images.has(image)) images.set(image, label)
    if (input && !images.has(input)) images.set(input, label)
    if (visual && !features.has(visual)) features.set(visual, label)
    return prior
  }

  for (const piece of owned) remember(piece, piece.name + ' in your wardrobe')
  return photos.map(({ capture, included, replaceId }, index) => {
    const duplicate = capture && remember(capture.piece, 'item ' + (index + 1), sourceOf(capture))
    const allowed =
      !duplicate || (capture?.acceptedDuplicate && capture.acceptedDuplicate === sourceOf(capture))
    const match = capture && matchingBasic(capture.piece, owned)
    const selected = !!(included && allowed && capture?.piece.name.trim())
    const updating = selected && !!match && match.id === replaceId
    return { capture, duplicate, included: selected, match, updating }
  })
}

export function togglePhoto(
  photos: ReviewPhoto[],
  index: number,
  reviewed: ReturnType<typeof reviewBatch>[number],
) {
  const { capture, included, duplicate } = reviewed
  if (!capture) return photos
  const acceptedDuplicate = !included && duplicate ? sourceOf(capture) : undefined
  return photos.map((photo, i) =>
    i === index
      ? {
          ...photo,
          included: !included,
          replaceId: undefined,
          capture: { ...capture, acceptedDuplicate },
        }
      : photo,
  )
}

// Only one photo can take the place of a given reference in a batch.
export function chooseReplacement(photos: BatchPhoto[], index: number, id: string) {
  return photos.map((photo, i) => {
    if (i === index) return { ...photo, replaceId: photo.replaceId === id ? undefined : id }
    return photo.replaceId === id ? { ...photo, replaceId: undefined } : photo
  })
}
