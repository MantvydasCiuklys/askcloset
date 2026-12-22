import * as Crypto from 'expo-crypto'
import { batchPhotos, canCrop, capture, captureMany, type BatchPhoto, type Capture } from './capture'
import type { Size } from './cropGeometry'
import type { RecoveredSelection } from './pickerRecovery'
import type { EditorProps } from './pieceEditor'
import { scanPhoto, scanWardrobe } from './scan'
import type { PhotoBatch } from './usePhotoBatch'
import type { PhotoTask } from './usePhotoTask'
import { useApprovedSelection } from './usePickerRecovery'
import type { PieceDraft } from './usePieceDraft'

type Options = {
  props: EditorProps
  task: PhotoTask
  form: PieceDraft
  photos: PhotoBatch
}

// Bring photos in from the camera, the library or a wardrobe scan.
export function usePhotoImport({ props, task, form, photos }: Options) {
  const { item, check, onBatch, replace } = props
  const { warn, working, setPreview, progress, setProgress, batchCheck, begin, finish } = task
  const { photoMode, scanMode, batch, setBatch, setUnidentified, accept } = photos
  const { source } = form

  function stop() {
    task.abort()
    if (progress?.completed.length) accept(progress.completed, true)
    finish()
  }
  useApprovedSelection(props.recovered, (selection) => {
    if (!onBatch || replace || item || check || source || batch.length) return
    if (selection.mode === 'flat' || selection.mode === 'outfit') {
      if (selection.mode === scanMode) void scan(false, undefined, selection)
    } else if (!scanMode) void pick(false, false, selection)
  })
  async function pick(camera: boolean, forceBatch = false, recovered?: RecoveredSelection) {
    const { current, signal } = begin()
    try {
      if (
        recovered
          ? recovered.mode === 'batch'
          : !camera && onBatch && (photoMode !== 'single' || forceBatch)
      ) {
        const results = await captureMany(
          (index, total, completed) => {
            working(total > 1 ? `Checking photo ${index} of ${total}` : 'Finding your clothes…')
            setProgress({ current: index, total, completed })
          },
          current,
          setPreview,
          batchCheck.start(),
          recovered,
        )
        if (current() && results) accept(results, forceBatch)
        return
      }
      const result = await capture(
        camera,
        () => {
          if (current()) working('Finding your clothes…')
        },
        setPreview,
        !!onBatch && !replace && !item,
        current,
        signal,
        onBatch && !replace && !item ? 'single' : undefined,
        recovered,
      )
      if (current() && result) accept(batchPhotos(result), forceBatch)
    } catch (error) {
      if (current())
        warn(
          error instanceof Error && error.message.startsWith('Allow camera')
            ? error.message
            : 'Couldn’t open that photo. Try a JPEG or PNG.',
        )
    } finally {
      if (current()) finish()
    }
  }
  async function scan(camera: boolean, retry?: Capture, recovered?: RecoveredSelection) {
    const { current, signal } = begin()
    let frame: { original: string; size: Size } | undefined
    function beginScan() {
      if (current()) working(scanMode === 'outfit' ? 'Separating your outfit…' : 'Finding each piece…')
    }
    function recover(issue: 'service' | 'unclear') {
      if (!frame) return
      setUnidentified({
        ...frame,
        issue,
        cutoutOnly: scanMode === 'outfit',
        piece: {
          id: Crypto.randomUUID(),
          photo: frame.original,
          name: '',
          color: '',
          material: '',
          style: 'Casual',
          category: 'Tops',
        },
      })
    }
    try {
      let results: BatchPhoto[] | undefined
      if (canCrop(retry) && scanMode) {
        beginScan()
        frame = { original: retry.original, size: retry.size }
        setPreview(frame.original)
        results = await scanPhoto(frame.original, frame.size, scanMode, signal)
      } else {
        results = await scanWardrobe(
          camera,
          beginScan,
          scanMode,
          (original, size) => {
            frame = { original, size }
            setPreview(original)
          },
          current,
          signal,
          recovered,
        )
      }
      if (!current() || !results) return
      if (!results.length) return recover('unclear')
      setUnidentified(undefined)
      setBatch(results)
    } catch (error) {
      if (!current()) return
      if (frame) recover('service')
      else warn(error instanceof Error ? error.message : 'Couldn’t scan this photo. Try again.')
    } finally {
      if (current()) finish()
    }
  }
  return { pick, scan, stop }
}
