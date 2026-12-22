import { useState } from 'react'
import { matchingBasic } from './basicPhotos'
import { keepEditedPhoto } from './batchDuplicates'
import { confirmedPiece, renamedBasic, type EditorProps } from './pieceEditor'
import { deletePhoto, saveProblem, upload } from './service'
import type { Piece } from './stylist'
import type { PhotoBatch } from './usePhotoBatch'
import type { PhotoTask } from './usePhotoTask'
import type { PieceDraft } from './usePieceDraft'

type Options = {
  props: EditorProps
  owned: Piece[]
  task: PhotoTask
  form: PieceDraft
  photos: PhotoBatch
}

// Return the open piece to its batch, to a shopping check or to the wardrobe.
export function usePieceSave({ props, owned, task, form, photos }: Options) {
  const { active, warn, working } = task
  const { draft, source, needsCutout, editing } = form
  const { batch, entry, finishReview } = photos
  const [saving, setSaving] = useState(false)
  async function save() {
    if (saving || !draft?.name.trim() || needsCutout) return
    const piece = renamedBasic(confirmedPiece(draft), props.item)
    if (editing !== undefined) {
      if (!entry || !source) return
      const target = batch[editing].replaceId
      const replaceId = target && matchingBasic(piece, owned)?.id === target ? target : undefined
      const next = [...batch]
      next[editing] = keepEditedPhoto(entry, { ...source, piece }, replaceId)
      finishReview(next)
      return
    }
    if (props.check) {
      props.on(piece, { ...(source ?? props.check), piece, reviewCrop: undefined })
      return
    }
    setSaving(true)
    working('Saving your item…')
    try {
      const photo = draft.photo?.startsWith('data:') ? await upload(draft.photo) : draft.photo
      if (active.current) props.on({ ...piece, photo })
      else if (photo && photo !== draft.photo) await deletePhoto(photo)
    } catch (error) {
      warn(saveProblem(error, 'Couldn’t save the photo. Check the connection and try again.'))
    } finally {
      setSaving(false)
      working('')
    }
  }
  return { saving, save }
}
