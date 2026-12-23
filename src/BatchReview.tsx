import React, { useEffect, useRef, useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { ScanMap } from './ScanMap'
import { PhotoProgress } from './PhotoProgress'
import { PhotoQualityHint } from './PhotoQualityHint'
import {
  Check,
  ImageOff,
  Pencil,
  Camera,
  Crop,
  Images,
  Eye,
  EyeOff,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  RotateCw,
} from 'lucide-react-native'
import { canCrop, type Capture, type BatchPhoto } from './capture'
import type { Piece } from './stylist'
import { createKeptUploads } from './keptUploads'
import { StorageFullError, deletePhoto, saveProblem, upload } from './service'
import { photoForBasic } from './basicPhotos'
import { togglePhoto, chooseReplacement, type ReviewedPhoto, type SimilarPhoto } from './batchDuplicates'
import {
  Action,
  Sheet,
  SheetFooter,
  useSheetWidth,
  Round,
  Photo,
  Tap,
  T,
  accent,
  center,
  ink,
  line,
  lilac,
  muted,
  row,
  spread,
  tile,
} from './ui'

type ScanView = { visible: boolean; page: number }
type Props = {
  photos: BatchPhoto[]
  reviewed: ReviewedPhoto[]
  review: () => void
  retryUnavailable: () => void
  update: (next: BatchPhoto[]) => void
  edit: (index: number) => void
  errorText: string
  addExtra: (source: Capture) => void
  scanned: boolean
  scanView: ScanView
  setScanView: (next: ScanView) => void
  camera: () => void
  library: () => void
  retry: (source: Capture, index: number) => void
  back: () => void
  onBatch: (pieces: Piece[]) => void
}

function PhotoCheck({ included }: { included: boolean }) {
  return (
    <View
      style={[
        center,
        {
          width: 24,
          height: 24,
          borderRadius: 8,
          borderWidth: 1.5,
          borderColor: included ? accent : '#bbb6c2',
          backgroundColor: included ? accent : 'white',
        },
      ]}
    >
      {included && <Check size={16} strokeWidth={2.5} color="white" />}
    </View>
  )
}

export function SimilarPhotos({
  previous,
  item,
  number,
}: {
  previous: SimilarPhoto
  item: Piece
  number: number
}) {
  const labels =
    previous.index === undefined
      ? ['In wardrobe', 'New photo']
      : ['Photo ' + (previous.index + 1), 'Photo ' + number]
  return (
    <View style={[row, { alignItems: 'flex-start', gap: 10 }]}>
      {[previous.piece, item].map((piece, i) => (
        <View key={i} style={{ flex: 1, gap: 6 }}>
          <View
            style={[
              center,
              { backgroundColor: i ? lilac : tile, borderRadius: 15, padding: 12, gap: 8 },
            ]}
          >
            <T size={13} color={i ? accent : muted} f="s">
              {labels[i]}
            </T>
            <View style={[center, { height: 118, width: '100%' }]}>
              {piece.photo ? <Photo item={piece} shadow /> : <ImageOff size={24} color={muted} />}
            </View>
          </View>
          <T f="s" size={14} lines={2} style={{ textAlign: 'center' }}>
            {piece.name}
          </T>
        </View>
      ))}
    </View>
  )
}

export function BatchReview({
  photos,
  reviewed,
  review,
  retryUnavailable,
  update,
  edit,
  back,
  onBatch,
  errorText,
  addExtra,
  scanned,
  scanView,
  setScanView,
  camera,
  library,
  retry,
}: Props) {
  const { width } = useWindowDimensions()
  const { visible: original, page } = scanView
  const [saving, setSaving] = useState(0)
  const [error, warn] = useState('')
  const [discard, askDiscard] = useState(false)
  const [compare, showComparison] = useState<number>()
  const active = useRef(true)
  const [uploads] = useState(() =>
    createKeptUploads(upload, deletePhoto, (problem) => !(problem instanceof StorageFullError)),
  )
  useEffect(() => {
    active.current = true
    uploads.open()
    return () => {
      active.current = false
      void uploads.close()
    }
  }, [uploads])
  const pending = reviewed.filter((p) => p.review).length
  const unavailable = reviewed.filter((p) => p.retryable).length
  const reviewLabel = pending === 1 ? 'Review 1 item' : 'Review ' + pending + ' items'
  const retryLabel = unavailable === 1 ? 'Retry 1 photo' : 'Retry ' + unavailable + ' photos'
  const updates = reviewed.filter((p) => p.updating).length
  // A camera roll selection can contain several outfits and single pieces.
  // Keep the marker numbers aligned with the full grid when paging originals.
  const scans = new Map<string, { source: Capture; indexes: number[] }>()
  reviewed.forEach(({ capture }, index) => {
    if (!canCrop(capture) || (!capture.cutoutOnly && !scanned)) return
    const group = scans.get(capture.original) ?? { source: capture, indexes: [] }
    group.indexes.push(index)
    scans.set(capture.original, group)
  })
  const currentPage = Math.max(0, Math.min(page, scans.size - 1))
  const group = [...scans.values()][currentPage]
  const wide = width >= 840 && photos.length > 2
  const side = wide && !!group && original
  useSheetWidth(wide ? (side ? 970 : 730) : undefined)
  const cols = width < 368 || photos.length <= 2 ? 2 : wide && !side && photos.length > 3 ? 4 : 3
  const hasDuplicates = reviewed.some((p) => !!p.duplicate)
  const numbered = !!group || (hasDuplicates && photos.length > 1)
  const hasSimilar = reviewed.some((p) => p.review && p.similar)
  const singleMatch = reviewed.length === 1 && reviewed[0].similar
  const comparing = compare === undefined ? undefined : reviewed[compare]
  function hint() {
    if (unavailable)
      return unavailable === 1
        ? 'One photo couldn’t be checked. Retry it or add the details yourself.'
        : 'Some photos couldn’t be checked. Retry just those or add the details yourself.'
    if (singleMatch) return 'These look alike. Keep both if you own two.'
    if (hasDuplicates && photos.length === 1)
      return 'This photo looks familiar. Keep another copy if you own both.'
    if (reviewed.some((p) => p.review && p.capture?.reviewCrop && !p.included))
      return hasDuplicates
        ? 'Repeated photos and unclear cutouts start unchecked. Select any you want to keep.'
        : 'Unclear cutouts start unchecked. Tap a cutout to edit or tick it to keep it.'
    if (hasDuplicates)
      return hasSimilar
        ? 'Repeated photos start unchecked. Tap Similar to compare.'
        : 'Repeated photos start unchecked. Select any you want to keep.'
    if (hasSimilar) return 'Tap Similar to compare photos. Uncheck any to skip.'
    return group && original
      ? 'Tap a number to select a piece. Tap a cutout to edit.'
      : 'Tap an item to edit it. Uncheck any to skip.'
  }
  const canSelect = reviewed.map(
    ({ capture, duplicate, included }) =>
      !!capture?.piece.name.trim() &&
      (!capture.cutoutOnly || !!capture.cutout) &&
      !duplicate &&
      (!capture.reviewCrop || included),
  )
  const allNew = canSelect.every((valid, index) => !valid || reviewed[index].included)
  function selectNew() {
    warn('')
    update(
      photos.map((shot, index) => {
        if (allNew)
          return reviewed[index].included
            ? { ...shot, included: false, skipped: true, replaceId: undefined }
            : shot
        return canSelect[index] ? { ...shot, included: true, skipped: false } : shot
      }),
    )
  }
  const selected = reviewed.flatMap(({ capture, included, match, updating }, index) =>
    capture && included
      ? [{ piece: updating && match ? photoForBasic(match, capture.piece) : capture.piece, index }]
      : [],
  )
  function toggle(index: number) {
    warn('')
    const shot = reviewed[index].capture
    if (!shot) return
    if (!shot.piece.name || (shot.cutoutOnly && !shot.cutout)) return edit(index)
    update(togglePhoto(photos, index, reviewed[index]))
  }
  function decide(include: boolean) {
    if (compare === undefined || !comparing) return
    warn('')
    update(togglePhoto(photos, compare, comparing, include))
    showComparison(undefined)
  }
  async function save() {
    if (!selected.length || saving) return
    const saved: (Piece & { photo: string })[] = []
    warn('')
    try {
      for (const { piece, index } of selected) {
        setSaving(saved.length + 1)
        const shot = photos[index].capture
        if (shot?.cutoutOnly && (!shot.cutout || shot.cutout !== piece.photo))
          throw new Error('Missing cutout')
        if (!piece.photo?.startsWith('data:')) throw new Error('Missing photo')
        saved.push({ ...piece, photo: await uploads.send(piece.photo, index) })
        if (!active.current) break
      }
    } catch (error) {
      const failed = selected[saved.length].index + 1
      warn(
        saveProblem(
          error,
          `Couldn’t save photo ${failed}. Try again to continue, or exclude it and add the rest.`,
        ),
      )
    }
    if (!active.current) return
    if (saved.length < selected.length) return setSaving(0)
    void uploads.commit(saved.map((piece) => piece.photo))
    onBatch(saved)
  }

  if (saving)
    return (
      <PhotoProgress
        status={`Saving item ${saving} of ${selected.length}`}
        preview={selected[saving - 1].piece.photo}
        progress={{ current: saving, total: selected.length }}
      />
    )
  const startOver = (
    <Tap
      label="Start over"
      on={() => askDiscard(true)}
      style={[center, { minHeight: 44, paddingHorizontal: wide ? 14 : 0 }]}
    >
      <T color={muted} size={14} f="m">
        Start over
      </T>
    </Tap>
  )
  return (
    <>
      <View style={{ gap: 8 }}>
        <View style={[spread, { flexWrap: 'wrap', gap: 5 }]}>
          <T f="s" size={17}>
            {group ? 'Review scan' : 'Review photos'}
          </T>
          <T f="s" size={14} color={accent}>
            {selected.length} of {photos.length} selected
          </T>
        </View>
        {!!pending && !singleMatch && (
          <View style={[row, { gap: 8 }]}>
            {!!unavailable && (
              <Tap
                label={retryLabel}
                on={retryUnavailable}
                style={[
                  row,
                  center,
                  { flex: 1, gap: 5, minHeight: 44, borderRadius: 12, backgroundColor: lilac },
                ]}
              >
                <RotateCcw size={15} color={accent} />
                <T color={accent} size={13} f="s">
                  {retryLabel}
                </T>
              </Tap>
            )}
            <Tap
              label={reviewLabel}
              on={review}
              style={[
                row,
                center,
                {
                  flex: 1,
                  gap: 5,
                  minHeight: 44,
                  borderRadius: 12,
                  backgroundColor: unavailable ? tile : lilac,
                },
              ]}
            >
              <T color={accent} size={14} f="s">
                {reviewLabel}
              </T>
              <ChevronRight size={15} color={accent} />
            </Tap>
          </View>
        )}
      </View>
      <View style={{ flexDirection: side ? 'row' : 'column', gap: side ? 24 : 8 }}>
        {group && (
          <View style={[{ gap: 7 }, side && { flex: 0.92 }]}>
            {original && (
              <ScanMap
                large={side}
                source={group.source}
                photos={group.indexes.map((i) => reviewed[i])}
                select={(i) => toggle(group.indexes[i])}
                markerNumbers={group.indexes.map((i) => i + 1)}
              />
            )}
            <PhotoQualityHint shot={group.source} />
            {original && scans.size > 1 && (
              <View style={[row, center, { gap: 14 }]}>
                <Round
                  size={42}
                  label="Previous scan"
                  icon={ChevronLeft}
                  on={() =>
                    setScanView({ visible: true, page: (currentPage + scans.size - 1) % scans.size })
                  }
                />
                <T f="m" size={14}>
                  Photo {currentPage + 1} of {scans.size}
                </T>
                <Round
                  size={42}
                  label="Next scan"
                  icon={ChevronRight}
                  on={() => setScanView({ visible: true, page: (currentPage + 1) % scans.size })}
                />
              </View>
            )}
            <View style={[spread, { gap: 10, flexWrap: 'wrap' }]}>
              <Tap
                label={original ? 'Hide original photo' : 'Show original photo'}
                on={() => setScanView({ page, visible: !original })}
                style={[row, { gap: 6, minHeight: 44 }]}
              >
                {original ? <EyeOff size={16} color={muted} /> : <Eye size={16} color={muted} />}
                <T f="m" size={13} color={muted}>
                  {original ? 'Hide original' : 'Show original'}
                </T>
              </Tap>
              <Tap
                label="Crop another piece"
                on={() => addExtra(group.source)}
                style={[row, { gap: 6, minHeight: 44 }]}
              >
                <Crop size={16} color={accent} />
                <T f="s" size={13} color={accent}>
                  Crop another piece
                </T>
              </Tap>
            </View>
          </View>
        )}
        <View style={[{ gap: 12 }, side && { flex: 1 }]}>
          <View style={[row, { gap: 12 }]}>
            <T size={14} color={muted} style={{ lineHeight: 19, flex: 1 }}>
              {hint()}
            </T>
            {photos.length > 2 && canSelect.some(Boolean) && (
              <Tap
                label={allNew ? 'Clear selection' : 'Select new items'}
                on={selectNew}
                style={[center, { minHeight: 42 }]}
              >
                <T color={accent} f="s" size={13}>
                  {allNew ? 'Clear all' : 'Select new'}
                </T>
              </Tap>
            )}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5, rowGap: 14 }}>
            {reviewed.map(({ capture, included, skipped, duplicate, similar }, index) => {
              const item = capture?.piece
              const needsCrop = capture?.cutoutOnly && !capture.cutout
              const turn = capture?.cutout && capture.upright
              const TurnIcon = turn === 3 ? RotateCcw : RotateCw
              const n = index + 1
              if (singleMatch && item)
                return (
                  <View key={item.id} style={{ width: '100%', paddingHorizontal: 5, gap: 10 }}>
                    <SimilarPhotos previous={singleMatch} item={item} number={n} />
                    <View style={[spread, { gap: 6 }]}>
                      <Tap
                        label="Edit photo 1"
                        on={() => edit(0)}
                        style={[row, { gap: 6, minHeight: 44 }]}
                      >
                        <Pencil size={15} color={accent} />
                        <T size={14} color={accent} f="s">
                          Edit details
                        </T>
                      </Tap>
                      <Tap
                        label={included ? 'Exclude photo 1' : 'Include photo 1'}
                        selected={included}
                        on={() => toggle(0)}
                        style={[row, { gap: 7, minHeight: 44 }]}
                      >
                        <PhotoCheck included={included} />
                        <T f="s" size={14}>
                          Keep both
                        </T>
                      </Tap>
                    </View>
                  </View>
                )
              if (photos.length === 1 && item && duplicate && !group)
                return (
                  <View key={item.id} style={[row, { flex: 1, paddingHorizontal: 5, gap: 14 }]}>
                    <Tap label="Edit photo 1" on={() => edit(0)} style={{ width: '37%', gap: 4 }}>
                      <View style={{ backgroundColor: tile, borderRadius: 14, padding: 9, height: 128 }}>
                        <Photo item={item} shadow />
                      </View>
                      <View style={[row, center, { gap: 5, minHeight: 34 }]}>
                        <Pencil size={14} color={accent} />
                        <T color={accent} f="m" size={13}>
                          Edit details
                        </T>
                      </View>
                    </Tap>
                    <View style={{ flex: 1, gap: 8 }}>
                      <T f="s" size={16}>
                        {item.name}
                      </T>
                      <T size={14} color={muted} style={{ lineHeight: 19 }}>
                        Same photo as {duplicate}
                      </T>
                      <Tap
                        label={included ? 'Exclude photo 1' : 'Include photo 1'}
                        selected={included}
                        on={() => toggle(0)}
                        style={[row, { gap: 8, minHeight: 44 }]}
                      >
                        <PhotoCheck included={included} />
                        <T f="s" size={14} style={{ flex: 1 }}>
                          Keep another copy
                        </T>
                      </Tap>
                    </View>
                  </View>
                )
              return (
                <View
                  key={item?.id ?? String(index)}
                  style={{
                    width: cols === 4 ? '25%' : cols === 3 ? '33.333%' : '50%',
                    paddingHorizontal: 5,
                    gap: 5,
                  }}
                >
                  {!item ? (
                    <View
                      style={[
                        center,
                        { padding: 9, gap: 10, backgroundColor: tile, borderRadius: 14, minHeight: 120 },
                      ]}
                    >
                      <ImageOff color={muted} size={20} />
                      <T color={muted} size={13} style={{ textAlign: 'center' }}>
                        Couldn’t open photo {n}. Try it separately as a JPEG or PNG.
                      </T>
                    </View>
                  ) : (
                    <>
                      <Tap label={`Edit photo ${n}`} on={() => edit(index)} style={{ gap: 7 }}>
                        <View
                          style={{
                            backgroundColor: included ? '#f5f2fa' : tile,
                            borderRadius: 15,
                            paddingHorizontal: 9,
                            paddingTop: numbered ? 18 : 11,
                            paddingBottom: 10,
                            height: wide ? 138 : cols === 2 ? 132 : width < 420 ? 110 : 122,
                            borderColor: included ? '#e5dbf5' : 'transparent',
                            borderWidth: 1,
                          }}
                        >
                          {needsCrop ? (
                            <View style={[center, { flex: 1 }]}>
                              <Crop size={25} color={accent} />
                            </View>
                          ) : (
                            <Photo
                              item={item}
                              shadow={included}
                              style={{ opacity: included ? 1 : 0.65 }}
                            />
                          )}
                          {numbered && (
                            <View
                              style={[
                                center,
                                {
                                  position: 'absolute',
                                  top: 6,
                                  left: 6,
                                  width: 21,
                                  height: 21,
                                  borderRadius: 14,
                                  backgroundColor: included ? accent : 'white',
                                  borderWidth: 1,
                                  borderColor: included ? accent : line,
                                },
                              ]}
                            >
                              <T f="s" color={included ? 'white' : ink} size={12}>
                                {n}
                              </T>
                            </View>
                          )}
                        </View>
                        <T f="s" size={14} lines={3}>
                          {item.name || `Photo ${n}`}
                        </T>
                        {skipped && (!item.name || capture?.reviewCrop || turn || item.tagSuggestion) ? (
                          <T color={muted} size={13} f="m">
                            Skipped
                          </T>
                        ) : capture?.reviewCrop && !included && !duplicate ? (
                          <View style={[row, { gap: 5 }]}>
                            <Crop size={13} color={accent} />
                            <T color={accent} size={13} f="m">
                              Check cutout
                            </T>
                          </View>
                        ) : turn ? (
                          <View style={[row, { gap: 5 }]}>
                            <TurnIcon size={13} color={accent} />
                            <T size={13} f="m" color={accent} style={{ flex: 1 }}>
                              {turn === 2 ? 'Upside down?' : 'Sideways?'}
                            </T>
                          </View>
                        ) : item.tagSuggestion ? (
                          <T size={13} color={accent} f="m">
                            Check type
                          </T>
                        ) : (
                          <View style={[row, { gap: 5 }]}>
                            <Pencil size={12} color={item.name ? muted : accent} />
                            <T size={13} color={item.name ? muted : accent} style={{ flex: 1 }}>
                              {needsCrop ? 'Crop one piece' : item.name ? item.category : 'Add details'}
                            </T>
                          </View>
                        )}
                      </Tap>
                      <Tap
                        label={`${included ? 'Exclude' : 'Include'} photo ${n}`}
                        selected={included}
                        on={() => toggle(index)}
                        style={[
                          center,
                          { position: 'absolute', right: 1, top: -4, width: 44, height: 44 },
                        ]}
                      >
                        <PhotoCheck included={included} />
                      </Tap>
                      {similar && (
                        <Tap
                          label={
                            'Compare photo ' +
                            n +
                            ' with ' +
                            (similar.index === undefined
                              ? similar.piece.name + ' in your wardrobe'
                              : 'photo ' + (similar.index + 1))
                          }
                          on={() => showComparison(index)}
                          style={[
                            row,
                            {
                              minHeight: 40,
                              backgroundColor: lilac,
                              borderRadius: 11,
                              paddingHorizontal: 5,
                              gap: 3,
                            },
                          ]}
                        >
                          <View style={[center, { width: 23, height: 27 }]}>
                            {similar.piece.photo ? (
                              <Photo item={similar.piece} />
                            ) : (
                              <ImageOff color={accent} size={16} />
                            )}
                          </View>
                          <T size={12} f="s" color={accent} style={{ flex: 1 }}>
                            Similar
                          </T>
                          <ChevronRight size={13} color={accent} />
                        </Tap>
                      )}
                      {!turn && !similar && !duplicate && capture && !scans.has(capture.original) && (
                        <PhotoQualityHint shot={capture} compact />
                      )}
                      {!!duplicate && (
                        <T size={13} f="m" color={accent} style={{ lineHeight: 17 }}>
                          Same photo as {duplicate}
                        </T>
                      )}
                      {capture?.issue && !item.name && !capture.edits && (
                        <Tap
                          label={`Retry photo ${n}`}
                          on={() => retry(capture, index)}
                          style={[row, { gap: 5, minHeight: 40 }]}
                        >
                          <RotateCcw size={14} color={accent} />
                          <T size={13} color={accent} f="s">
                            Retry
                          </T>
                        </Tap>
                      )}
                    </>
                  )}
                </View>
              )
            })}
          </View>
        </View>
      </View>
      {reviewed.map(
        ({ included, match, updating, capture }, index) =>
          included &&
          match && (
            <Tap
              key={capture!.piece.id}
              label={(updating ? 'Undo update for ' : 'Use photo for ') + match.name}
              selected={updating}
              on={() => update(chooseReplacement(photos, index, match.id))}
              style={[
                row,
                { backgroundColor: updating ? lilac : tile, borderRadius: 13, padding: 10, gap: 10 },
              ]}
            >
              <View style={{ width: 39, height: 44 }}>
                <Photo item={match} />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <T size={13} color={muted}>
                  {updating ? 'Updating your basic' : 'Similar basic in your wardrobe'}
                </T>
                <T size={14} f="s" color={accent}>
                  {updating ? match.name + ' · Undo' : 'Use photo for ' + match.name}
                </T>
              </View>
              {updating && <Check size={17} color={accent} />}
            </Tap>
          ),
      )}
      {!wide && startOver}
      {compare !== undefined && comparing?.capture && comparing.similar && (
        <Sheet title="Same piece?" close={() => showComparison(undefined)}>
          <SimilarPhotos
            previous={comparing.similar}
            item={comparing.capture.piece}
            number={compare + 1}
          />
          <T color={muted} size={15} style={{ lineHeight: 21 }}>
            {comparing.similar.index === undefined
              ? 'Keep both to add the new photo as a separate item.'
              : 'If these show the same piece, you can skip the second photo.'}
          </T>
          <View style={[row, { gap: 8 }]}>
            <Action
              secondary
              label={'Skip photo ' + (compare + 1)}
              caption={comparing.similar.index === undefined ? 'Skip new photo' : undefined}
              on={() => decide(false)}
              style={{ flex: 1, paddingHorizontal: 5 }}
            />
            <Action
              label="Keep both"
              on={() => decide(true)}
              style={{ flex: 1, paddingHorizontal: 5 }}
            />
          </View>
        </Sheet>
      )}
      <SheetFooter>
        {!!(error || errorText) && (
          <T color="#904530" size={14} style={{ marginBottom: 8 }}>
            {error || errorText}
          </T>
        )}
        {discard ? (
          <View style={{ gap: 10 }}>
            <T size={15} f="s" style={{ textAlign: 'center' }}>
              Discard these unsaved photos and edits?
            </T>
            <View style={[row, { gap: 8 }]}>
              <Action
                secondary
                danger
                label="Discard photos"
                on={back}
                style={{ flex: 1, paddingHorizontal: 4 }}
              />
              <Action
                label="Keep reviewing"
                on={() => askDiscard(false)}
                style={{ flex: 1, paddingHorizontal: 4 }}
              />
            </View>
          </View>
        ) : (
          <View
            style={{ gap: 10, flexDirection: wide ? 'row' : 'column', justifyContent: 'space-between' }}
          >
            {wide && startOver}
            {!scanned && (
              <View style={[row, { gap: 8 }, wide && { flex: 1.25 }]}>
                <Action
                  icon={Camera}
                  secondary
                  label="Take another"
                  caption={width < 380 ? 'Camera' : undefined}
                  on={camera}
                  style={{ flex: 1, paddingHorizontal: 4, height: wide ? 50 : 44 }}
                />
                <Action
                  icon={Images}
                  secondary
                  label="Add more photos"
                  caption={width < 380 ? 'Library' : 'Add photos'}
                  on={library}
                  style={{ flex: 1, paddingHorizontal: 4, height: wide ? 50 : 44 }}
                />
              </View>
            )}
            <Action
              icon={Check}
              label={
                updates
                  ? updates === selected.length
                    ? updates === 1
                      ? 'Update 1 item'
                      : 'Update ' + updates + ' items'
                    : 'Add ' + (selected.length - updates) + ' · Update ' + updates
                  : selected.length
                    ? `Add ${selected.length} ${selected.length === 1 ? 'item' : 'items'}`
                    : 'Select items to add'
              }
              style={wide && { flex: 1, maxWidth: scanned ? 322 : 264 }}
              disabled={!selected.length}
              on={save}
            />
          </View>
        )}
      </SheetFooter>
    </>
  )
}
