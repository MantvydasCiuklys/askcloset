import { reviewBatch } from './batchDuplicates'
import { batchPhotos, canCrop, identifyPhoto, type Capture } from './capture'
import { recheckedBatch } from './pieceEditor'
import { lookup } from './service'
import type { Piece } from './stylist'
import type { PhotoBatch } from './usePhotoBatch'
import type { PhotoTask } from './usePhotoTask'
import type { PieceDraft } from './usePieceDraft'

type Options = {
  owned: Piece[]
  onBatch?: (pieces: Piece[]) => void
  task: PhotoTask
  form: PieceDraft
  photos: PhotoBatch
  scan: (camera: boolean, retry: Capture) => Promise<void>
}

// Repeat the analysis of photos that are already in the editor.
export function photoRetry({ owned, onBatch, task, form, photos, scan }: Options) {
  const { warn, working, setPreview, setProgress, batchCheck, begin, finish } = task
  const { scanMode, batch, setBatch, reviewed, setUnidentified } = photos
  const { showPhoto, clearDraft } = form

  async function retryUnavailable() {
    const failed = reviewed.filter((row) => row.retryable)
    if (!failed.length) return
    const { current } = begin()
    const check = batchCheck.start()
    let next = batch
    try {
      for (const [i, { capture: photo }] of failed.entries()) {
        if (!current()) return
        if (!canCrop(photo)) continue
        working('Retrying photo ' + (i + 1) + ' of ' + failed.length)
        setPreview(photo.original)
        // Successes replace rows immediately. Stop must never append them again.
        setProgress({ current: i + 1, total: failed.length, completed: [] })
        const result = await check(photo.original, photo.size)
        if (!current() || result.issue === 'service') return
        next = recheckedBatch(next, photo, result)
        setBatch(next)
      }
    } catch {
      if (current()) warn('Couldn’t finish the retry. Your completed checks are still here.')
    } finally {
      if (current()) finish()
    }
  }
  async function retryPhoto(photo: Capture, index?: number) {
    if (!canCrop(photo)) return
    if (scanMode && index === undefined) return scan(false, photo)
    const { current, signal } = begin()
    working('Finding your clothes…')
    setPreview(photo.original)
    try {
      const result = await identifyPhoto(photo.original, photo.size, !!onBatch, signal)
      if (!current()) return
      if (result.issue === 'service') {
        warn('Photo analysis is still unavailable. Try again later or enter the details yourself.')
        return
      }
      if (index !== undefined) {
        setBatch(recheckedBatch(batch, photo, result))
        if (result.issue || (photo.cutoutOnly && !result.cutoutOnly))
          warn('We still couldn’t identify this photo. Try a closer crop.')
        return
      }
      // An inconclusive retry must never make a restricted source saveable.
      if (photo.cutoutOnly && !result.cutoutOnly) {
        warn('Try a closer crop around a single garment.')
        return
      }
      if (result.issue) {
        warn('We still couldn’t identify this photo. Try a closer crop.')
        return
      }
      setUnidentified(undefined)
      if (!result.cutoutOnly && photo.edits) {
        result.edits = photo.edits
        result.piece = { ...result.piece, ...photo.edits }
      }
      const shots = batchPhotos(result)
      const [review] = reviewBatch(shots, owned, lookup)
      if (onBatch && (result.cutoutOnly || review.duplicate || review.similar || review.match)) {
        setBatch(shots)
        clearDraft()
      } else showPhoto(result)
    } catch {
      if (current()) warn('We couldn’t retry this photo. Try a closer crop or enter the details.')
    } finally {
      if (current()) finish()
    }
  }
  return { retryUnavailable, retryPhoto }
}
