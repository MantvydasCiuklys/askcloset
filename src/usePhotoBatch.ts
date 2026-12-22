import { useMemo, useState } from 'react'
import { reviewBatch } from './batchDuplicates'
import type { BatchPhoto, Capture } from './capture'
import { confirmedPiece, type EditorProps } from './pieceEditor'
import { lookup } from './service'
import type { Piece } from './stylist'
import type { PieceDraft } from './usePieceDraft'

type Options = {
  startWith: EditorProps['startWith']
  owned: Piece[]
  onBatch: EditorProps['onBatch']
  form: PieceDraft
  warn: (message: string) => void
}
export type PhotoBatch = ReturnType<typeof usePhotoBatch>

// The way photos are being added and every photo waiting for review.
export function usePhotoBatch({ startWith, owned, onBatch, form, warn }: Options) {
  const { draft, source, editing, quickReview, showPhoto, clearDraft } = form
  const [photoMode, setPhotoMode] = useState(startWith === 'list' ? undefined : startWith)
  const scanMode = photoMode === 'single' ? undefined : photoMode
  const [unidentified, setUnidentified] = useState<Capture>()
  const [extra, setExtra] = useState<Capture>()
  const [batch, setBatch] = useState<BatchPhoto[]>([])
  // Keep the original hidden after returning from a crop or detail edit.
  const [scanView, setScanView] = useState({ visible: true, page: 0 })
  const reviewed = useMemo(() => (batch.length ? reviewBatch(batch, owned, lookup) : []), [batch, owned])
  const entry = editing === undefined ? undefined : reviewed[editing]
  const pending = reviewed.filter((row) => row.review).length

  function startOver() {
    clearDraft()
    setUnidentified(undefined)
    setBatch([])
    setScanView({ visible: true, page: 0 })
    setPhotoMode(undefined)
  }
  function reviewPhoto(index: number, quick = false, photos = batch) {
    const shot = photos[index]?.capture
    if (!shot) return
    form.setEditing(index)
    form.setQuickReview(quick)
    showPhoto(shot)
    if (shot.cutoutOnly && !shot.cutout && !quick) form.setCropping(true)
  }
  function finishReview(next: BatchPhoto[]) {
    setBatch(next)
    clearDraft()
    if (quickReview) {
      // A skipped item can resolve a later comparison. Rebuild from the actual
      // choices instead of stepping through stale indices or reordering photos.
      const index = reviewBatch(next, owned, lookup).findIndex((row) => row.review)
      if (index >= 0) reviewPhoto(index, true, next)
    }
  }
  function accept(photos: BatchPhoto[], forceBatch: boolean) {
    if (!photos.length) return
    if (photos.every((photo) => !photo.capture)) {
      warn('Couldn’t open the selected photos. Try a JPEG or PNG.')
      return
    }
    const only = photos.length === 1 && !batch.length && !source ? photos[0].capture : undefined
    if (only?.cutoutOnly && !only.cutout) return setUnidentified(only)
    if (only && !forceBatch && !only.cutoutOnly) {
      const [review] = reviewBatch(photos, owned, lookup)
      if (!onBatch || (!review.match && !review.duplicate && !review.similar)) return showPhoto(only)
    }
    // Preserve edits on the first piece when a camera sequence becomes a batch.
    const previous =
      source && draft
        ? [{ capture: { ...source, piece: confirmedPiece(draft) }, included: !!draft.name.trim() }]
        : batch
    setBatch([...previous, ...photos])
    clearDraft()
  }
  return {
    photoMode,
    setPhotoMode,
    scanMode,
    unidentified,
    setUnidentified,
    extra,
    setExtra,
    batch,
    setBatch,
    scanView,
    setScanView,
    reviewed,
    entry,
    pending,
    startOver,
    reviewPhoto,
    finishReview,
    accept,
  }
}
