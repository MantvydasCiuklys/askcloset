import { useState } from 'react'
import { photoForBasic } from './basicPhotos'
import type { Capture } from './capture'
import type { EdgeEditor } from './edgeEditor'
import type { Piece } from './stylist'

type Options = {
  item?: Piece
  check?: Capture
  replace?: Piece
  startCrop?: boolean
  warn: (message: string) => void
}
export type PieceDraft = ReturnType<typeof usePieceDraft>

// The piece on screen, the photo it came from and any photo edit in progress.
// `editing` is its row when the piece was opened from a batch.
export function usePieceDraft({ item, check, replace, startCrop, warn }: Options) {
  const [editing, setEditing] = useState<number>()
  const [quickReview, setQuickReview] = useState(false)
  const [draft, setDraft] = useState<Piece | undefined>(item ?? check?.piece)
  const [source, setSource] = useState(check)
  const [cropping, setCropping] = useState(!!startCrop)
  const [undo, setUndo] = useState<{
    source: Capture
    draft: Piece
    kind: 'crop' | 'edge edit' | 'rotation'
  }>()
  const [edges, setEdges] = useState<EdgeEditor>()
  const clean = source?.cutout
  const uncut = source?.crop?.image ?? source?.original
  const needsCutout = source?.cutoutOnly && (!clean || draft?.photo !== clean)
  const background = !source?.cutoutOnly && draft?.photo === uncut && draft?.photo !== clean
  function showPhoto(result: Capture) {
    setSource(result)
    // Keep references in saved looks, the owner's labels and laundry status.
    const piece = replace ? photoForBasic(replace, result.piece) : result.piece
    setDraft({ ...piece, ...result.edits })
    warn('')
    setCropping(false)
  }
  function updateDetails(patch: NonNullable<Capture['edits']>) {
    if (!draft) return
    setDraft({ ...draft, ...patch })
    // Remember only deliberate edits, including label confirmations and
    // cleared fields, even after returning to an item from batch review.
    if (source) {
      const edits = { ...source.edits, ...patch }
      if ('materialEstimated' in patch && !('material' in patch)) edits.material = draft.material
      setSource({ ...source, edits })
    }
  }
  function clearDraft() {
    setEdges(undefined)
    setDraft(undefined)
    setSource(undefined)
    setCropping(false)
    setEditing(undefined)
    setQuickReview(false)
    setUndo(undefined)
    warn('')
  }
  return {
    editing,
    setEditing,
    quickReview,
    setQuickReview,
    draft,
    setDraft,
    source,
    setSource,
    cropping,
    setCropping,
    undo,
    setUndo,
    edges,
    setEdges,
    clean,
    uncut,
    needsCutout,
    background,
    showPhoto,
    updateDetails,
    clearDraft,
  }
}
