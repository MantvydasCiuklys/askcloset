import { correctOrientation, type Capture } from './capture'
import { prepareEdges, trimEdges } from './edgeEditor'
import { analyze } from './service'
import type { Piece } from './stylist'
import type { PhotoTask } from './usePhotoTask'
import type { PieceDraft } from './usePieceDraft'

type Options = { replace?: Piece; task: PhotoTask; form: PieceDraft }

// Change the photo of the open piece. Only the latest edit can be undone.
export function photoEdits({ replace, task, form }: Options) {
  const { warn, working, setPreview, begin, finish } = task
  const { draft, setDraft, source, setSource, undo, setUndo, edges, setEdges, background } = form

  async function rotatePhoto() {
    if (!source?.upright || !source.cutout || !draft) return
    const { current, signal } = begin()
    working('Turning your photo upright…')
    try {
      const { shot, piece, refreshed } = await correctOrientation(
        source,
        signal,
        (cutout) => {
          if (!current()) return
          setPreview(cutout)
          working('Rechecking item details…')
        },
        { draft, background, replacing: !!replace },
      )
      if (!current()) return
      setUndo({ source, draft, kind: 'rotation' })
      setSource(shot)
      setDraft(piece)
      if (!refreshed)
        warn('Photo rotated. We couldn’t recheck the details, so your labels are unchanged.')
    } catch {
      if (current()) warn('Couldn’t turn this photo. Try rotating it in Crop.')
    } finally {
      if (current()) {
        finish()
      }
    }
  }
  function undoPhoto() {
    if (!undo || !draft) return
    const edits = source?.edits ?? undo.source.edits
    const previous = { ...undo.source, edits }
    const piece = { ...undo.draft, ...edits }
    if (source?.orientationSet) {
      previous.upright = undefined
      previous.orientationSet = true
    }
    if (undo.kind === 'rotation')
      piece.photo = background ? (previous.crop?.image ?? previous.original) : previous.cutout
    setSource(previous)
    setDraft(piece)
    setUndo(undefined)
    warn('')
  }
  async function refineEdges() {
    if (!source?.cutout) return
    const { current } = begin()
    working('Preparing the cutout…')
    try {
      const edit = await prepareEdges(source)
      if (current()) setEdges(edit)
    } catch {
      if (current()) warn('Couldn’t open the cutout. Try cropping the photo.')
    } finally {
      if (current()) finish()
    }
  }
  async function applyEdges(png: string) {
    if (!edges || !source || !draft) return
    const { current, signal } = begin()
    working('Rechecking the edited cutout…')
    setPreview(png)
    try {
      const { cutout, isolation } = await trimEdges(edges, png)
      if (!current()) return
      const fresh = await analyze(cutout, signal).catch(() => undefined)
      if (!current()) return
      // Keep user-entered labels. A recognition failure must not revert
      // their brushwork or reuse features from a different silhouette.
      const piece = { ...draft, photo: cutout, visual: fresh?.visual, appearance: fresh?.appearance }
      setUndo({ source, draft, kind: 'edge edit' })
      setSource({ ...source, cutout, isolation, piece: replace && fresh ? fresh : piece })
      setDraft(piece)
      setEdges(undefined)
      if (!fresh) warn('Edits kept. We’ll use your labels for matches.')
    } catch {
      if (current()) warn('Couldn’t read the edited image. Try leaving more of the piece visible.')
    } finally {
      if (current()) {
        finish()
      }
    }
  }
  function applyCrop(shot: Capture) {
    if (draft && source) setUndo({ source, draft, kind: 'crop' })
    if (!shot.cutout && draft && !replace)
      shot.piece = {
        ...draft,
        photo: shot.piece.photo,
        visual: undefined,
        appearance: undefined,
        tagSuggestion: undefined,
      }
    form.showPhoto(shot)
  }
  return { rotatePhoto, undoPhoto, refineEdges, applyEdges, applyCrop }
}
