import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Platform, View, useWindowDimensions } from 'react-native'
import {
  batchPhotos,
  canCrop,
  capture,
  captureMany,
  identifyPhoto,
  uprightLayers,
  type BatchPhoto,
  type Capture,
} from './capture'
import * as Crypto from 'expo-crypto'
import { ScanStart } from './WardrobeStart'
import { scanPhoto, scanWardrobe } from './scan'
import type { Size } from './cropGeometry'
import { PhotoStart, PhotoRecovery } from './PhotoStart'
import { PhotoDetails, DescribeItem, References, CategoryChoice, LabelChoices } from './PhotoDetails'
import { describeFind } from './describeFind.ts'
import { ClosetVideo } from './ClosetVideo'
import { useBatchCheck } from './useBatchCheck'
import { PhotoProgress } from './PhotoProgress'
import { PhotoQualityHint } from './PhotoQualityHint'
import { keepEditedPhoto, reviewBatch, togglePhoto } from './batchDuplicates'
import { basicCatalog, basicName } from './basics'
import { detectedLabels, matchingBasic, photoForBasic } from './basicPhotos'
import { Crop } from './Crop'
import { BatchReview, SimilarPhotos } from './BatchReview'
import {
  ArrowLeft,
  Camera,
  RotateCcw,
  RotateCw,
  Check,
  Trash2,
  Pencil,
  Crop as CropIcon,
  Eraser,
  Image as Picture,
  ImagePlus,
  Scissors,
} from 'lucide-react-native'
import {
  Field,
  SheetFooter,
  useSheetPage,
  useSheetDismiss,
  useUnsavedSheet,
  Photo,
  Action,
  Tap,
  Tags,
  T,
  accent,
  lilac,
  tile,
  line,
  muted,
  center,
  row,
  spread,
} from './ui'
import { Piece, Data, isPersonal, styles } from './stylist'
import { analyze, analyzePhoto, deletePhoto, lookup, requirePhotoAccount, upload } from './service'
import { Retouch } from './Retouch'
import { prepareEdges, trimEdges, type EdgeEditor } from './edgeEditor'

type EditorProps = {
  guest?: boolean
  item?: Piece
  onBatch?: (pieces: Piece[]) => void
  owned?: Piece[]
  startCrop?: boolean
  startWith?: 'single' | 'flat' | 'outfit'
  basics?: () => void
  video?: () => void
  replace?: Piece
} & (
  | { check: Capture; on: (p: Piece, revised: Capture) => void }
  | { check?: undefined; on: (p: Piece) => void }
)

// A retry may turn one photo into several pieces, shifting all later indices.
// Keep every other row untouched, including manual edits and skip decisions.
function recheckedBatch(photos: BatchPhoto[], photo: Capture, result: Capture) {
  const index = photos.findIndex((row) => row.capture === photo)
  if (index < 0 || result.issue === 'service') return photos
  const next = photos.slice()
  if (result.issue || (photo.cutoutOnly && !result.cutoutOnly)) {
    // A detected person must still be cropped, even after an inconclusive retry.
    next[index] = {
      ...next[index],
      capture: { ...photo, issue: 'unclear', cutoutOnly: photo.cutoutOnly || result.cutoutOnly },
    }
  } else next.splice(index, 1, ...batchPhotos(result))
  return next
}

export function Editor(props: EditorProps) {
  const { width, height } = useWindowDimensions()
  const { item, check, onBatch, replace, owned = [] } = props
  const [photoMode, setPhotoMode] = useState(props.startWith)
  const scanMode = photoMode === 'single' ? undefined : photoMode
  const batchCheck = useBatchCheck()
  const [video, showVideo] = useState(false)
  const [preview, setPreview] = useState<string>()
  const [progress, setProgress] = useState<{ current: number; total: number; completed: BatchPhoto[] }>()
  const [unidentified, setUnidentified] = useState<Capture>()
  const [extra, setExtra] = useState<Capture>()
  const [batch, setBatch] = useState<BatchPhoto[]>([])
  // Keep the original hidden after returning from a crop or detail edit.
  const [scanView, setScanView] = useState({ visible: true, page: 0 })
  const [editing, setEditing] = useState<number>()
  const [quickReview, setQuickReview] = useState(false)
  const reviewed = useMemo(() => (batch.length ? reviewBatch(batch, owned, lookup) : []), [batch, owned])
  const entry = editing === undefined ? undefined : reviewed[editing]
  const offerChoice = entry && (quickReview || entry.review || !entry.included)
  const pending = reviewed.filter((row) => row.review).length
  const active = useRef(true)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])
  const [draft, setDraft] = useState<Piece | undefined>(item ?? check?.piece)
  const [busy, working] = useState('')
  const [error, warn] = useState('')
  const [source, setSource] = useState(check)
  const [cropping, setCropping] = useState(!!props.startCrop)
  const clean = source?.cutout
  const uncut = source?.crop?.image ?? source?.original
  const needsCutout = source?.cutoutOnly && (!clean || draft?.photo !== clean)
  const background = !source?.cutoutOnly && draft?.photo === uncut && draft?.photo !== clean
  const upright = source?.upright
  const turnLabel = upright === 2 ? 'Rotate 180°' : upright === 3 ? 'Rotate left' : 'Rotate right'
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
  const [manual, setManual] = useState(false)
  const [undo, setUndo] = useState<{
    source: Capture
    draft: Piece
    kind: 'crop' | 'edge edit' | 'rotation'
  }>()
  const detected =
    replace && source?.cutout && !source.edits ? detectedLabels(replace, source.piece) : undefined
  const comparison = offerChoice && !undo && entry?.similar
  const otherType = entry && !source?.edits?.name && !source?.edits?.category && draft?.tagSuggestion
  const keepLabel = !offerChoice
    ? 'Done editing'
    : !undo && entry?.duplicate
      ? 'Keep copy'
      : comparison
        ? 'Keep both'
        : quickReview && pending > 1
          ? 'Keep & next'
          : 'Keep piece'
  const [edges, setEdges] = useState<EdgeEditor>()
  const request = useRef<AbortController | undefined>(undefined)
  useEffect(() => () => request.current?.abort(), [])
  const [saving, setSaving] = useState(false)
  const page = manual
    ? 'manual'
    : video
      ? 'video'
      : cropping || extra
        ? 'crop'
        : busy
          ? 'progress'
          : edges
            ? 'edges'
            : editing !== undefined
              ? 'detail-' + editing
              : batch.length
                ? 'batch'
                : draft
                  ? 'preview'
                  : (photoMode ?? 'start')
  useSheetPage(page === 'batch' ? 'batch-' + batch[0]?.capture?.piece.id : page, page === 'batch')

  // A close gesture first returns to the previous step. Review selections
  // stay mounted while the user decides whether to throw away the import.
  const baseline = check?.piece ?? item
  const edited =
    !!draft &&
    (entry ? source !== entry.capture || draft.photo !== entry.capture?.piece.photo : draft !== baseline)
  useSheetDismiss(
    busy && !saving
      ? stop
      : extra
        ? () => setExtra(undefined)
        : cropping && source?.cutout
          ? () => setCropping(false)
          : editing !== undefined && !edited && !edges
            ? clearDraft
            : undefined,
  )
  const confirmDiscard = useUnsavedSheet(
    !saving &&
      !manual &&
      (!!edges || edited || (editing === undefined && batch.some((shot) => shot.included))),
    edges
      ? 'your edge edits'
      : editing !== undefined || baseline
        ? 'your item edits'
        : batch.length > 1
          ? 'the photos and edits in this batch'
          : 'this unsaved item',
    edges ? () => setEdges(undefined) : editing !== undefined ? clearDraft : undefined,
  )

  // A cancelled or dismissed picker can still resolve. Ignore stale results
  // and stop a large library selection before the next image leaves the device.
  function begin() {
    warn('')
    request.current?.abort()
    const task = new AbortController()
    request.current = task
    return {
      signal: task.signal,
      current: () => active.current && request.current === task && !task.signal.aborted,
    }
  }
  function finish() {
    request.current = undefined
    setProgress(undefined)
    setPreview(undefined)
    working('')
  }
  function stop() {
    request.current?.abort()
    batchCheck.cancel()
    if (progress?.completed.length) accept(progress.completed, true)
    finish()
  }
  async function rotatePhoto() {
    if (!source?.upright || !source.cutout || !draft) return
    const { current, signal } = begin()
    working('Turning your photo upright…')
    try {
      const layers = await uprightLayers(source)
      if (!current()) return
      setPreview(layers.cutout)
      working('Rechecking item details…')
      // Only the cutout goes back for classification. Its existing outline
      // and alignment must survive both a new segmentation and a failed one.
      const result = await analyzePhoto(layers.cutout, signal).catch(() => undefined)
      if (!current()) return
      const fresh = result?.piece.name?.trim() ? result.piece : undefined
      const piece = {
        ...(fresh && !replace ? fresh : draft),
        ...source.edits,
        id: draft.id,
        photo: background ? layers.crop.image : layers.cutout,
        visual: fresh?.visual,
        appearance: fresh?.appearance,
      }
      setUndo({ source, draft, kind: 'rotation' })
      const suggestions = fresh?.category === piece.category ? result?.suggestions : undefined
      setSource({ ...source, ...layers, piece: replace && fresh ? fresh : piece, suggestions })
      setDraft(piece)
      if (!fresh) warn('Photo rotated. We couldn’t recheck the details, so your labels are unchanged.')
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
    setEditing(index)
    setQuickReview(quick)
    showPhoto(shot)
    if (shot.cutoutOnly && !shot.cutout && !quick) setCropping(true)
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
        ? [{ capture: { ...source, piece: confirmed(draft) }, included: !!draft.name.trim() }]
        : batch
    setBatch([...previous, ...photos])
    clearDraft()
  }
  async function pick(camera: boolean, forceBatch = false) {
    const { current, signal } = begin()
    try {
      if (!camera && onBatch && (photoMode !== 'single' || forceBatch)) {
        const results = await captureMany(
          (index, total, completed) => {
            working(total > 1 ? `Checking photo ${index} of ${total}` : 'Finding your clothes…')
            setProgress({ current: index, total, completed })
          },
          current,
          setPreview,
          batchCheck.start(),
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
  async function scan(camera: boolean, retry?: Capture) {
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
  function confirmed(draft: Piece): Piece {
    return {
      ...draft,
      tagSuggestion: undefined,
      name: draft.name.trim(),
      color: draft.color.trim(),
      material: draft.material.trim(),
    }
  }
  async function save() {
    if (saving || !draft?.name.trim() || needsCutout) return
    const piece = confirmed(draft)
    if (
      item?.template &&
      item.name === piece.name &&
      piece.color &&
      (piece.color !== item.color || piece.template !== item.template)
    ) {
      const old = basicCatalog.find((b) => b.template === item.template)
      const next = basicCatalog.find((b) => b.template === piece.template)
      if (next && old && item.name === basicName(old, item.color))
        piece.name = basicName(next, piece.color)
    }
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
    } catch {
      warn('Couldn’t save the photo. Check the connection and try again.')
    } finally {
      setSaving(false)
      working('')
    }
  }
  if (manual && onBatch)
    return (
      <DescribeItem
        initial={draft}
        back={() => setManual(false)}
        owned={owned}
        save={(piece) => onBatch([piece])}
      />
    )
  if (video && onBatch)
    return (
      <ClosetVideo
        scan3d={props.video}
        back={() => showVideo(false)}
        review={(results) => {
          showVideo(false)
          accept(results, true)
        }}
      />
    )
  if (cropping && canCrop(source))
    return (
      <Crop
        source={source}
        done={(shot) => {
          if (draft) setUndo({ source, draft, kind: 'crop' })
          if (!shot.cutout && draft && !replace)
            shot.piece = {
              ...draft,
              photo: shot.piece.photo,
              visual: undefined,
              appearance: undefined,
              tagSuggestion: undefined,
            }
          showPhoto(shot)
        }}
        cancel={source.cutoutOnly && !source.cutout && !check ? clearDraft : () => setCropping(false)}
      />
    )
  if (busy)
    return (
      <PhotoProgress
        status={busy}
        preview={preview}
        progress={progress}
        resume={batchCheck.resume}
        cancel={saving ? undefined : stop}
      />
    )
  if (edges)
    return (
      <>
        {!!error && <T color="#904530">{error}</T>}
        <Retouch
          cutout={edges.cutout}
          restore={edges.restore}
          onCancel={() => {
            warn('')
            setEdges(undefined)
          }}
          onApply={applyEdges}
        />
      </>
    )
  if (canCrop(extra)) {
    return (
      <Crop
        source={{
          ...extra,
          crop: undefined,
          edits: undefined,
          upright: undefined,
          orientationSet: undefined,
          piece: {
            id: extra.piece.id,
            name: '',
            category: 'Tops',
            color: '',
            material: '',
            style: 'Casual',
            photo: extra.original,
          },
        }}
        cancel={() => setExtra(undefined)}
        done={(shot) => {
          const piece = { ...shot.piece, id: Crypto.randomUUID() }
          setBatch([...batch, { capture: { ...shot, piece }, included: !!piece.name.trim() }])
          setExtra(undefined)
          setUnidentified(undefined)
          warn('')
        }}
      />
    )
  }
  if (batch.length && onBatch && editing === undefined) {
    return (
      <BatchReview
        reviewed={reviewed}
        review={() =>
          reviewPhoto(
            reviewed.findIndex((row) => row.review),
            true,
          )
        }
        retryUnavailable={retryUnavailable}
        photos={batch}
        update={setBatch}
        edit={reviewPhoto}
        back={startOver}
        onBatch={onBatch}
        errorText={error}
        scanned={!!scanMode}
        scanView={scanView}
        setScanView={setScanView}
        addExtra={setExtra}
        camera={() => pick(true, true)}
        library={() => pick(false, true)}
        retry={retryPhoto}
      />
    )
  }
  // A quick decision needs the proposed name (or the blank field) beside
  // the photo, above the crop tools. The comparison already labels both.
  const nameFirst = offerChoice && !comparison && !needsCutout
  const compactReview = nameFirst && height < 680
  const nameFields = draft && (
    <View style={{ gap: 8, marginTop: compactReview ? -9 : undefined }}>
      <Field label="Name" value={draft.name} on={(name) => updateDetails({ name })} text="Item name" />
      {otherType && (
        <Tap
          label={'Use ' + otherType.name}
          on={() => updateDetails({ ...otherType, tagSuggestion: undefined, buttonFront: undefined })}
          style={[
            row,
            {
              gap: 8,
              backgroundColor: lilac,
              borderRadius: 13,
              paddingHorizontal: 12,
              minHeight: 44,
            },
          ]}
        >
          <T f="m" size={14} color={accent} style={{ flex: 1 }}>
            Use {otherType.name.toLowerCase()} instead
          </T>
        </Tap>
      )}
    </View>
  )
  return (
    <>
      {editing !== undefined && (
        <View style={[spread, { gap: 8 }]} accessibilityLiveRegion="polite">
          <Tap
            label="Back to photos"
            on={() => confirmDiscard(clearDraft)}
            style={[row, { gap: 7, minHeight: 34 }]}
          >
            <ArrowLeft color={accent} size={16} />
            <T f="m" color={accent}>
              Back to photos
            </T>
          </Tap>
          {quickReview && (
            <T f="s" color={muted} size={14}>
              {pending} left
            </T>
          )}
        </View>
      )}
      {!!error && <T color="#904530">{error}</T>}
      {unidentified && canCrop(unidentified) ? (
        <PhotoRecovery
          photo={unidentified}
          back={startOver}
          crop={() => setExtra(unidentified)}
          retry={() => retryPhoto(unidentified)}
          describe={() => setManual(true)}
        />
      ) : draft ? (
        <>
          {comparison && editing !== undefined ? (
            <View style={{ gap: 9 }}>
              <SimilarPhotos previous={comparison} item={draft} number={editing + 1} />
              <T size={14} color={muted}>
                If both show the same piece, skip the one on the right.
              </T>
            </View>
          ) : (
            <View
              style={{
                backgroundColor: tile,
                height: compactReview ? 116 : 174,
                borderRadius: 17,
                padding: compactReview ? 7 : 12,
                marginTop: compactReview ? -8 : undefined,
              }}
            >
              <Photo key={draft.photo} item={draft} shadow={!!clean && draft.photo === clean} />
              {undo && (
                <Tap
                  label={'Undo ' + undo.kind}
                  on={undoPhoto}
                  style={[
                    row,
                    {
                      position: 'absolute',
                      right: 7,
                      top: 7,
                      gap: 5,
                      paddingHorizontal: 10,
                      borderRadius: 19,
                      backgroundColor: 'white',
                      minHeight: 38,
                    },
                  ]}
                >
                  <RotateCcw size={14} color={accent} />
                  <T color={accent} f="s" size={13}>
                    Undo
                  </T>
                </Tap>
              )}
            </View>
          )}
          {nameFirst && nameFields}
          {offerChoice && entry?.duplicate && !undo && (
            <T size={14} color={muted}>
              Same photo as {entry.duplicate}. Keep a copy only if you own both.
            </T>
          )}
          {upright && clean ? (
            <Tap
              label={turnLabel}
              on={rotatePhoto}
              style={[
                row,
                {
                  minHeight: 46,
                  paddingHorizontal: 12,
                  borderRadius: 13,
                  gap: 7,
                  backgroundColor: lilac,
                  marginTop: -8,
                },
              ]}
            >
              <T f="m" size={14} style={{ flex: 1 }}>
                {upright === 2 ? 'Looks upside down?' : 'Looks sideways?'}
              </T>
              {upright === 3 ? (
                <RotateCcw size={16} color={accent} />
              ) : (
                <RotateCw size={16} color={accent} />
              )}
              <T f="s" size={14} color={accent}>
                {turnLabel}
              </T>
            </Tap>
          ) : source?.reviewCrop ? (
            <T size={14} color={muted}>
              Check the edges and label. Crop again if this shows part of another piece.
            </T>
          ) : (
            <PhotoQualityHint shot={source} />
          )}
          {!!source && !clean && canCrop(source) && (
            <View style={{ gap: 5, marginTop: compactReview ? -8 : undefined }}>
              <T f="s">
                {source.issue === 'service' ? 'Photo analysis is unavailable' : 'Check this photo'}
              </T>
              <T color={muted} size={14} style={{ lineHeight: 20 }}>
                {source.cutoutOnly
                  ? 'We couldn’t isolate a garment. Crop around one piece and leave faces outside the frame.'
                  : nameFirst
                    ? 'Crop or keep the whole photo.'
                    : 'Crop one item or enter its details below. Saving keeps the entire image shown.'}
              </T>
              {!!source.issue && !check && editing === undefined && (
                <View style={[row, { gap: 18, flexWrap: 'wrap' }]}>
                  <Tap
                    label="Retry analysis"
                    on={() => retryPhoto(source)}
                    style={[row, { gap: 6, minHeight: 42 }]}
                  >
                    <RotateCcw size={16} color={accent} />
                    <T f="s" size={14} color={accent}>
                      Retry analysis
                    </T>
                  </Tap>
                  {!!onBatch && (
                    <Tap
                      label="Describe an item"
                      on={() => setManual(true)}
                      style={[row, { gap: 6, minHeight: 42 }]}
                    >
                      <Pencil size={16} color={accent} />
                      <T f="s" size={14} color={accent}>
                        Describe instead
                      </T>
                    </Tap>
                  )}
                </View>
              )}
            </View>
          )}
          {!item && source && (canCrop(source) || clean) && (
            <View style={{ gap: 10, marginTop: -9 }}>
              <View style={[row, { gap: 4 }]}>
                {[
                  {
                    label: 'Crop photo',
                    caption: 'Crop',
                    icon: CropIcon,
                    action: canCrop(source) ? () => setCropping(true) : undefined,
                  },
                  {
                    label: 'Refine edges',
                    caption: 'Retouch',
                    icon: Eraser,
                    action:
                      Platform.OS === 'web' && clean && draft.photo === clean ? refineEdges : undefined,
                  },
                  {
                    label: 'Toggle background',
                    caption: draft.photo === clean ? 'Original' : 'Cutout',
                    icon: draft.photo === clean ? Picture : Scissors,
                    action:
                      clean && uncut && !source.cutoutOnly
                        ? () => setDraft({ ...draft, photo: draft.photo === clean ? uncut : clean })
                        : undefined,
                  },
                  {
                    label: 'Choose another photo',
                    caption: 'Change',
                    icon: ImagePlus,
                    action: !check && editing === undefined ? clearDraft : undefined,
                  },
                ].map(
                  ({ label, caption, icon: Icon, action }) =>
                    action && (
                      <Tap
                        key={label}
                        label={label}
                        style={[center, { flex: 1, gap: 5, minHeight: 55, borderRadius: 11 }]}
                        on={action}
                        hover={{ backgroundColor: tile }}
                      >
                        <Icon size={18} color={accent} />
                        <T f="s" size={13} color={accent}>
                          {caption}
                        </T>
                      </Tap>
                    ),
                )}
              </View>
              {!!clean && draft.photo !== clean && (
                <T color={muted} size={14} style={{ lineHeight: 20 }}>
                  You’ll save the background too. Tap Cutout to remove it.
                </T>
              )}
            </View>
          )}
          {!!detected && source && (
            <Tap
              label={'Use photo details for ' + source.piece.name}
              style={[row, { padding: 12, gap: 10, backgroundColor: lilac, borderRadius: 14 }]}
              on={() => updateDetails(detected)}
            >
              <View style={{ flex: 1, gap: 3 }}>
                <T f="s" size={14}>
                  {source.piece.name}
                </T>
                <T size={13} color={muted}>
                  {detected.name
                    ? 'Update the label to match the photo?'
                    : 'Update the details and keep your name?'}
                </T>
              </View>
              <T f="s" size={14} color={accent}>
                Use details
              </T>
            </Tap>
          )}
          {!nameFirst && nameFields}
          {!!source?.suggestions && !replace && source.piece.category === draft.category && (
            <LabelChoices
              key={source.piece.id}
              choices={source.suggestions}
              draft={draft}
              update={updateDetails}
            />
          )}
          <CategoryChoice
            active={draft.category}
            on={(category) => {
              if (category === draft.category) return
              const template = draft.template
                ? (describeFind(draft.name, category).basic?.template ??
                  basicCatalog.find((b) => b.category === category)?.template)
                : undefined
              updateDetails({ category, template })
            }}
          />
          {draft.template && <References draft={draft} update={updateDetails} />}
          <PhotoDetails key={editing} draft={draft} update={updateDetails} />
          <SheetFooter>
            <View style={[row, { gap: 9 }]}>
              {offerChoice && editing !== undefined && (
                <Action
                  secondary
                  label={entry.capture?.crop ? 'Skip piece' : 'Skip photo'}
                  on={() => finishReview(togglePhoto(batch, editing, entry, false))}
                  style={{ flex: 1, paddingHorizontal: 3 }}
                />
              )}
              {onBatch && editing === undefined && !!source && (
                <Action
                  icon={Camera}
                  secondary
                  label="Take another"
                  caption={width < 380 ? 'Another' : undefined}
                  on={() => pick(true, true)}
                  style={{ flex: 1, paddingHorizontal: 3 }}
                />
              )}
              <Action
                icon={Check}
                style={{ flex: 1.33, paddingHorizontal: 4 }}
                caption={
                  onBatch && editing === undefined && source && width < 380 ? 'Add item' : undefined
                }
                label={
                  editing !== undefined
                    ? keepLabel
                    : check
                      ? 'Check against wardrobe'
                      : item
                        ? 'Save changes'
                        : replace
                          ? 'Save photo'
                          : 'Add to wardrobe'
                }
                on={save}
                disabled={!draft.name.trim() || needsCutout}
              />
            </View>
          </SheetFooter>
        </>
      ) : photoMode ? (
        <ScanStart
          pick={photoMode === 'single' ? pick : scan}
          mode={photoMode}
          back={startOver}
          signIn={props.guest ? requirePhotoAccount : undefined}
          basics={props.basics}
        />
      ) : (
        <PhotoStart
          guest={props.guest}
          replacement={replace?.name}
          video={onBatch ? props.video : undefined}
          importVideo={
            onBatch && props.video
              ? () => {
                  if (!requirePhotoAccount()) return
                  warn('')
                  showVideo(true)
                }
              : undefined
          }
          camera={props.guest ? requirePhotoAccount : () => pick(true)}
          library={() => pick(false)}
          multiple={!!onBatch}
          scan={(mode) => {
            warn('')
            setPhotoMode(mode)
          }}
          basics={props.basics}
          describe={() => setManual(true)}
        />
      )}
    </>
  )
}
export function Profile({ data, on, clear }: { data: Data; on: (d: Data) => void; clear: () => void }) {
  const [name, set] = useState(data.name)
  const [preference, choose] = useState(data.preference)
  useUnsavedSheet(name !== data.name || preference !== data.preference, 'your profile edits')
  const personal = data.items.filter(isPersonal).length
  const samples = data.items.length - personal
  return (
    <>
      <Field label="First name" text="Optional" value={name} maxLength={20} on={set} />
      <T f="s" size={14} style={{ marginBottom: -9 }}>
        Preferred style
      </T>
      <Tags list={styles} active={preference} on={choose} />
      <Action
        label="Save preferences"
        icon={Check}
        on={() => on({ ...data, name: name.trim(), preference })}
      />
      <View style={{ borderTopColor: line, borderTopWidth: 1, paddingTop: 15, gap: 11 }}>
        <T f="s">Your wardrobe</T>
        <T size={14} color={muted} style={{ lineHeight: 22 }}>
          {personal} personal {personal === 1 ? 'item' : 'items'} · {samples}{' '}
          {samples === 1 ? 'sample' : 'samples'}
        </T>
        {samples > 0 && (
          <Action secondary danger label="Clear sample wardrobe" icon={Trash2} on={clear} />
        )}
      </View>
    </>
  )
}
