import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { ScanMap } from './ScanMap'
import { PhotoProgress } from './PhotoProgress'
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
} from 'lucide-react-native'
import { canCrop, type Capture, type BatchPhoto } from './capture'
import type { Piece } from './stylist'
import { deletePhoto, lookup, upload } from './service'
import { photoForBasic } from './basicPhotos'
import { reviewBatch, togglePhoto, chooseReplacement } from './batchDuplicates'
import {
  Action,
  SheetFooter,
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
  owned: Piece[]
  update: (next: BatchPhoto[]) => void
  edit: (index: number) => void
  errorText: string
  addExtra: (source: Capture) => void
  scanned: boolean
  scanView: ScanView
  setScanView: (next: ScanView) => void
  camera: () => void
  library: () => void
  back: () => void
  onBatch: (pieces: Piece[]) => void
}

export function BatchReview({
  photos,
  owned,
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
}: Props) {
  const { width } = useWindowDimensions()
  const { visible: original, page } = scanView
  const [saving, setSaving] = useState(0)
  const [error, warn] = useState('')
  const active = useRef(true)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])
  const reviewed = useMemo(() => reviewBatch(photos, owned, lookup), [photos, owned])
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
  const group = [...scans.values()][page]
  const cols = width < 368 || photos.length <= 2 ? 2 : 3
  const hasDuplicates = reviewed.some((p) => !!p.duplicate)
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
        saved.push({ ...piece, photo: await upload(piece.photo) })
        if (!active.current) break
      }
    } catch {
      const failed = selected[saved.length].index + 1
      warn(`Couldn’t save photo ${failed}. Try again or exclude it and add the rest.`)
    }
    if (active.current && saved.length === selected.length) {
      onBatch(saved)
      return
    }
    // Nothing was committed to the wardrobe. Clean up uploads on failure or dismissal.
    await Promise.allSettled(saved.map((piece) => deletePhoto(piece.photo)))
    if (active.current) setSaving(0)
  }

  if (saving)
    return (
      <PhotoProgress
        status={`Saving item ${saving} of ${selected.length}`}
        preview={selected[saving - 1].piece.photo}
        progress={{ current: saving, total: selected.length }}
      />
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
        {group && (
          <>
            {original && (
              <ScanMap
                source={group.source}
                photos={group.indexes.map((i) => reviewed[i])}
                select={(i) => toggle(group.indexes[i])}
                markerNumbers={group.indexes.map((i) => i + 1)}
              />
            )}
            {original && scans.size > 1 && (
              <View style={[row, center, { gap: 14 }]}>
                <Round
                  size={35}
                  label="Previous scan"
                  icon={ChevronLeft}
                  on={() => setScanView({ visible: true, page: (page + scans.size - 1) % scans.size })}
                />
                <T f="m" size={14}>
                  Photo {page + 1} of {scans.size}
                </T>
                <Round
                  size={35}
                  label="Next scan"
                  icon={ChevronRight}
                  on={() => setScanView({ visible: true, page: (page + 1) % scans.size })}
                />
              </View>
            )}
            <View style={[spread, { gap: 10, flexWrap: 'wrap' }]}>
              <Tap
                label={original ? 'Hide original photo' : 'Show original photo'}
                on={() => setScanView({ page, visible: !original })}
                style={[row, { gap: 6, minHeight: 36 }]}
              >
                {original ? <EyeOff size={16} color={muted} /> : <Eye size={16} color={muted} />}
                <T f="m" size={13} color={muted}>
                  {original ? 'Hide original' : 'Show original'}
                </T>
              </Tap>
              <Tap
                label="Crop another piece"
                on={() => addExtra(group.source)}
                style={[row, { gap: 6, minHeight: 36 }]}
              >
                <Crop size={16} color={accent} />
                <T f="s" size={13} color={accent}>
                  Crop another piece
                </T>
              </Tap>
            </View>
          </>
        )}
        <T size={14} color={muted} style={{ lineHeight: 19 }}>
          {hasDuplicates
            ? 'Duplicate photos start unchecked. Select any you want to keep.'
            : group && original
              ? 'Tap a number to include or skip. Tap a cutout to edit.'
              : 'Tap an item to edit its details. Uncheck any to skip.'}
        </T>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5, rowGap: 14 }}>
        {reviewed.map(({ capture, included, duplicate }, index) => {
          const item = capture?.piece
          const needsCrop = capture?.cutoutOnly && !capture.cutout
          const n = index + 1
          return (
            <View
              key={item?.id ?? String(index)}
              style={{ width: cols === 3 ? '33.333%' : '50%', paddingHorizontal: 5, gap: 5 }}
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
                        paddingTop: group ? 18 : 11,
                        paddingBottom: 10,
                        height: cols === 2 ? 132 : width < 420 ? 110 : 122,
                        borderColor: included ? '#e5dbf5' : 'transparent',
                        borderWidth: 1,
                      }}
                    >
                      {needsCrop ? (
                        <View style={[center, { flex: 1 }]}>
                          <Crop size={25} color={accent} />
                        </View>
                      ) : (
                        <Photo item={item} shadow={included} style={{ opacity: included ? 1 : 0.65 }} />
                      )}
                      {group && (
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
                    <T f="s" size={14} lines={2}>
                      {item.name || `Photo ${n}`}
                    </T>
                    <View style={[row, { gap: 5 }]}>
                      <Pencil size={12} color={item.name ? muted : accent} />
                      <T size={13} color={item.name ? muted : accent} style={{ flex: 1 }}>
                        {needsCrop ? 'Crop one piece' : item.name ? item.category : 'Add details'}
                      </T>
                    </View>
                  </Tap>
                  <Tap
                    label={`${included ? 'Exclude' : 'Include'} photo ${n}`}
                    selected={included}
                    on={() => toggle(index)}
                    style={[center, { position: 'absolute', right: 1, top: -4, width: 44, height: 44 }]}
                  >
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
                  </Tap>
                  {!!duplicate && (
                    <T size={13} f="m" color={accent} style={{ lineHeight: 17 }}>
                      Same photo as {duplicate}
                    </T>
                  )}
                </>
              )}
            </View>
          )
        })}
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
      <View style={{ gap: 8 }}>
        {!scanned && <Action icon={Images} secondary label="Add more photos" on={library} />}
        <Tap label="Start over" on={back} style={[center, { minHeight: 36 }]}>
          <T color={muted} size={14} f="m">
            Start over
          </T>
        </Tap>
      </View>
      <SheetFooter>
        {!!(error || errorText) && (
          <T color="#904530" size={14} style={{ marginBottom: 8 }}>
            {error || errorText}
          </T>
        )}
        <View style={{ gap: 10 }}>
          {!scanned && <Action icon={Camera} secondary label="Take another" on={camera} />}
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
            disabled={!selected.length}
            on={save}
          />
        </View>
      </SheetFooter>
    </>
  )
}
