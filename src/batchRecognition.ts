import type { BatchCheck, Capture } from './capture'

// One import owns this cache. Keys are the exact resized, metadata-free pixels
// we would send to recognition. Never reuse a result across people or imports.
export function reuseBatchRecognition(
  recognize: BatchCheck,
  id: () => string,
  signal: AbortSignal,
): BatchCheck {
  const results = new Map<string, Capture>()
  function copy(shot: Capture): Capture {
    if (shot.outfit?.length) {
      const outfit = shot.outfit.map(copy)
      return { ...outfit[0], outfit }
    }
    return { ...shot, piece: { ...shot.piece, id: id() } }
  }
  return async (original, size) => {
    if (signal.aborted) throw new Error('Import cancelled')
    const previous = results.get(original)
    if (previous) return copy(previous)
    const result = await recognize(original, size)
    if (signal.aborted) throw new Error('Import cancelled')
    if (!result.issue && result.cutout) results.set(original, result)
    return result
  }
}
