import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { Check, ImageOff, Pencil, Camera, Crop, Images } from 'lucide-react-native'
import type { BatchPhoto } from './capture'
import type { Piece } from './stylist'
import { deletePhoto, lookup, upload } from './service'
import { photoForBasic } from './basicPhotos'
import { reviewBatch, togglePhoto, chooseReplacement } from './batchDuplicates'
import { Action, SheetFooter, Photo, Tap, T, accent, center, line, muted, row, spread, tile } from './ui'

type Props = {
  photos: BatchPhoto[]
  owned: Piece[]
  update: (next: BatchPhoto[]) => void
  edit: (index: number) => void
  errorText: string
  addExtra?: () => void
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
  camera,
  library,
}: Props) {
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
  const selected = reviewed.flatMap(({ capture, included, match, updating }, index) =>
    capture && included
      ? [{ piece: updating && match ? photoForBasic(match, capture.piece) : capture.piece, index }]
      : [],
  )
  function toggle(index: number) {
    warn('')
    update(togglePhoto(photos, index, reviewed[index]))
  }
  async function save() {
    if (!selected.length || saving) return
    const saved: (Piece & { photo: string })[] = []
    warn('')
    try {
      for (const { piece } of selected) {
        setSaving(saved.length + 1)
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
      <View style={[center, { paddingVertical: 48, gap: 16 }]}>
        <ActivityIndicator size="large" color={accent} />
        <T f="m">
          Saving item {saving} of {selected.length}
        </T>
      </View>
    )
  return (
    <>
      <View style={{ gap: 5 }}>
        <View style={[spread, { flexWrap: 'wrap', gap: 4 }]}>
          <T f="s" size={17}>
            {addExtra ? 'Review scan' : 'Review photos'}
          </T>
          <T f="m" size={14} color={accent}>
            {selected.length} of {photos.length} selected
          </T>
        </View>
        <T size={14} color={muted}>
          {reviewed.some((photo) => photo.duplicate)
            ? 'Duplicate photos start unchecked. Select any you want to keep or tap to crop a different item.'
            : addExtra && photos.length === 1
              ? 'One piece found. Use Crop another piece to select more from this photo.'
              : 'Tap an item to edit its details. Uncheck any to skip.'}
        </T>
      </View>
      <View style={{ gap: 10 }}>
        {reviewed.map(({ capture, included, duplicate, match, updating }, index) => {
          const item = capture?.piece
          const n = index + 1
          if (!item)
            return (
              <View
                key={index}
                style={[row, { gap: 11, padding: 12, borderRadius: 14, backgroundColor: tile }]}
              >
                <ImageOff color={muted} size={20} />
                <T color={muted} size={14} style={{ flex: 1 }}>
                  Couldn’t open photo {n}. Try it separately as a JPEG or PNG.
                </T>
              </View>
            )
          return (
            <View
              key={item.id}
              style={{
                borderWidth: 1,
                borderColor: updating ? accent : line,
                borderRadius: 15,
                padding: 8,
                gap: 5,
              }}
            >
              <View style={[row, { gap: 5 }]}>
                <Tap
                  label={`Edit photo ${n}`}
                  on={() => edit(index)}
                  style={[row, { flex: 1, gap: 11 }]}
                >
                  <View
                    style={{ width: 56, height: 60, padding: 5, borderRadius: 9, backgroundColor: tile }}
                  >
                    <Photo item={item} />
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <T lines={1} f="s">
                      {item.name || `Photo ${n}`}
                    </T>
                    <T lines={1} size={13} color={item.name ? muted : accent}>
                      {item.name
                        ? [item.category, item.color].filter(Boolean).join(' · ')
                        : 'Enter details to include'}
                    </T>
                    {!!duplicate && (
                      <T size={13} f="m" color={accent} style={{ lineHeight: 17 }}>
                        Same photo as {duplicate}
                      </T>
                    )}
                  </View>
                  <Pencil size={16} color={muted} />
                </Tap>
                <Tap
                  label={`${included ? 'Exclude' : 'Include'} photo ${n}`}
                  selected={included}
                  on={() => (item.name ? toggle(index) : edit(index))}
                  style={[center, { width: 42, height: 48 }]}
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
              </View>
              {included && match && (
                <Tap
                  label={(updating ? 'Undo update for ' : 'Use photo for ') + match.name}
                  selected={updating}
                  on={() => update(chooseReplacement(photos, index, match.id))}
                  style={[row, { backgroundColor: tile, borderRadius: 10, padding: 8, gap: 9 }]}
                >
                  <View style={{ width: 36, height: 39 }}>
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
              )}
            </View>
          )
        })}
      </View>
      <View style={{ gap: 10 }}>
        {addExtra ? (
          <Action secondary icon={Crop} label="Crop another piece" on={addExtra} />
        ) : (
          <Action icon={Images} secondary label="Add more photos" on={library} />
        )}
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
          {!addExtra && <Action icon={Camera} secondary label="Take another" on={camera} />}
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
