import type { Data, Piece } from './stylist.ts'

// An older receipt may still point to a previous photo of the same item.
// Check file references across both collections, independently of piece IDs.
export function removedMedia(previous: Data, next: Data) {
  if (previous.items === next.items && previous.shopping === next.shopping) return []
  const ids = new Set<string>()
  function visit(data: Data, include: boolean) {
    function record(piece: Piece) {
      for (const id of [piece.photo, piece.modelId]) {
        if (!id || id.startsWith('data:')) continue
        if (include) ids.add(id)
        else ids.delete(id)
      }
    }
    data.items.forEach(record)
    data.shopping?.forEach(({ piece }) => record(piece))
  }
  visit(previous, true)
  if (ids.size) visit(next, false)
  return [...ids]
}
