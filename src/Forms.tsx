import React, { useState } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { canCrop } from './capture'
import * as Crypto from 'expo-crypto'
import { ScanStart } from './WardrobeStart'
import { PhotoStart, PhotoRecovery } from './PhotoStart'
import { DescribeItem } from './PhotoDetails'
import { ClosetList } from './ClosetListView'
import { ClosetVideo } from './ClosetVideo'
import { PhotoProgress } from './PhotoProgress'
import { Crop } from './Crop'
import { BatchReview } from './BatchReview'
import { PieceForm } from './PieceForm'
import { ArrowLeft } from 'lucide-react-native'
import { useSheetPage, useSheetDismiss, useUnsavedSheet, Tap, T, accent, muted, row, spread } from './ui'
import { requirePhotoAccount } from './service'
import { Retouch } from './Retouch'
import { photoEdits } from './photoEdits'
import { photoRetry } from './photoRetry'
import { uncroppedPhoto, type EditorProps } from './pieceEditor'
import { usePhotoBatch } from './usePhotoBatch'
import { usePhotoImport } from './usePhotoImport'
import { usePhotoTask } from './usePhotoTask'
import { usePieceDraft } from './usePieceDraft'
import { usePieceSave } from './usePieceSave'

export function Editor(props: EditorProps) {
  const { width, height } = useWindowDimensions()
  const { item, check, onBatch, replace, owned = [] } = props
  const [video, showVideo] = useState(false)
  const [manual, setManual] = useState(false)
  const [listing, setListing] = useState(props.startWith === 'list')
  const task = usePhotoTask()
  const { busy, error, warn } = task
  const form = usePieceDraft({ item, check, replace, startCrop: props.startCrop, warn })
  const { draft, source, cropping, setCropping, edges, setEdges, editing, clearDraft } = form
  const photos = usePhotoBatch({ startWith: props.startWith, owned, onBatch, form, warn })
  const { photoMode, scanMode, unidentified, setUnidentified, extra, setExtra } = photos
  const { batch, setBatch, reviewed, entry, startOver, reviewPhoto } = photos
  const { pick, scan, stop } = usePhotoImport({ props, task, form, photos })
  const { retryUnavailable, retryPhoto } = photoRetry({ owned, onBatch, task, form, photos, scan })
  const edits = photoEdits({ replace, task, form })
  const { saving, save } = usePieceSave({ props, owned, task, form, photos })
  const page = listing
    ? 'list'
    : manual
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

  if (listing && onBatch)
    return <ClosetList owned={owned} back={() => setListing(false)} save={onBatch} />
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
          photos.accept(results, true)
        }}
      />
    )
  if (cropping && canCrop(source))
    return (
      <Crop
        source={source}
        done={edits.applyCrop}
        cancel={source.cutoutOnly && !source.cutout && !check ? clearDraft : () => setCropping(false)}
      />
    )
  if (busy)
    return (
      <PhotoProgress
        status={busy}
        preview={task.preview}
        progress={task.progress}
        resume={task.batchCheck.resume}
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
          onApply={edits.applyEdges}
        />
      </>
    )
  if (canCrop(extra)) {
    return (
      <Crop
        source={uncroppedPhoto(extra)}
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
        scanView={photos.scanView}
        setScanView={photos.setScanView}
        addExtra={setExtra}
        camera={() => pick(true, true)}
        library={() => pick(false, true)}
        retry={retryPhoto}
      />
    )
  }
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
          {form.quickReview && (
            <T f="s" color={muted} size={14}>
              {photos.pending} left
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
        <PieceForm
          draft={draft}
          form={form}
          photos={photos}
          edits={edits}
          item={item}
          check={check}
          replace={replace}
          multiple={!!onBatch}
          width={width}
          height={height}
          retry={retryPhoto}
          recheck={props.recheck}
          describe={() => setManual(true)}
          another={() => pick(true, true)}
          save={save}
        />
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
          list={() => setListing(true)}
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
            photos.setPhotoMode(mode)
          }}
          basics={props.basics}
          describe={() => setManual(true)}
        />
      )}
    </>
  )
}
