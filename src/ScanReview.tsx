import React, { useMemo, useRef, useState } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { Camera, Check, ChevronUp, Download, Pencil, Scissors, Video } from 'lucide-react-native'
import { frameCount } from './videoFrames'
import { fabricLabel } from './fabric'
import { GarmentViewer } from './GarmentViewer'
import { ExportModel } from './ModelPreview'
import { CategoryChoice, PhotoDetails } from './PhotoDetails'
import { matchingBasic, photoForBasic } from './basicPhotos'
import { sameTypeAndColor } from './purchase'
import { modelBytes, saveScan, scanIssues, type Scan } from './scanService'
import { saveProblem } from './service'
import type { Piece } from './stylist'
import {
  Action,
  Field,
  Photo,
  Sheet,
  SheetFooter,
  useUnsavedSheet,
  T,
  Tap,
  accent,
  center,
  lilac,
  line,
  muted,
  row,
  tile,
} from './ui'

export type ScanEdits = { draft: Piece; attach?: string }

type ReviewProps = {
  owned: Piece[]
  target?: Piece
  shopping?: boolean
  close: () => void
  save: (piece: Piece, pendingModel?: string) => void
  scan: Scan
  start: () => void
  changes?: ScanEdits
  adjust: (changes: ScanEdits) => void
  guided: boolean
  photoIndex?: number
}
export function ScanReview(props: ReviewProps) {
  const busy = useRef(false)
  return (
    <Sheet
      title={props.scan.model ? 'Review 3D scan' : 'Review photo'}
      width={562}
      close={() => {
        if (!busy.current) props.close()
      }}
    >
      <ReviewContent {...props} busy={busy} />
    </Sheet>
  )
}

function ReviewContent({
  scan,
  target,
  owned,
  busy,
  start,
  adjust,
  guided,
  photoIndex,
  changes,
  save,
  shopping,
}: ReviewProps & { busy: React.RefObject<boolean> }) {
  const [editing, edit] = useState(scan.needsDetails)
  const [draft, set] = useState(changes?.draft ?? scan.piece)
  const [attach, choose] = useState<string | undefined>(changes?.attach)
  const [saving, setSaving] = useState(false)
  const [failed, fail] = useState('')
  const [exporting, showExport] = useState(false)
  const bytes = useMemo(() => (scan.model ? modelBytes(scan.model) : undefined), [scan.model])
  const basic = !bytes && !shopping && !target ? matchingBasic(draft, owned) : undefined
  const similar =
    shopping || target
      ? []
      : bytes
        ? owned.filter((p) => sameTypeAndColor(p, draft))
        : basic
          ? [basic]
          : []
  const existing = target ?? similar.find((p) => p.id === attach)
  const { width, height } = useWindowDimensions()
  const short = !bytes && photoIndex !== undefined && width >= 520 && height < 510
  const compact = !!bytes && width < 500 && height < 770
  const confirmExit = useUnsavedSheet(
    !saving && (!!bytes || draft !== scan.piece || !!attach),
    bytes ? 'your unsaved 3D scan and its details' : 'the changes to this photo',
  )
  const photo = (
    <View
      style={[
        center,
        {
          height: short ? Math.max(108, Math.min(170, height * 0.91 - 180)) : 187,
          width: short ? '29%' : undefined,
          padding: short ? 6 : 14,
          borderRadius: 15,
          backgroundColor: tile,
        },
      ]}
    >
      <Photo item={scan.piece} />
    </View>
  )
  const alternatives = scan.piece.tagSuggestion && [scan.piece, scan.piece.tagSuggestion]
  const showAlternatives = !editing && alternatives?.some((tag) => tag.name === draft.name)
  const ready = !!existing || !!draft.name.trim()
  const single = photoIndex !== undefined
  const actionLabel = () => {
    if (shopping)
      return bytes ? 'Check against wardrobe' : single ? 'Check this photo' : 'Check front photo'
    if (!bytes) return existing ? 'Save photo to basic' : 'Save photo only'
    if (existing) return existing.modelId ? 'Replace 3D view' : 'Save 3D view'
    return similar.length ? 'Add as new item' : 'Add to wardrobe'
  }
  const update = (patch: Partial<Piece>) => {
    set((p) => ({ ...p, ...patch }))
    choose(undefined)
  }
  async function keep() {
    if (!ready || busy.current) return
    busy.current = true
    setSaving(true)
    fail('')
    const piece = existing
      ? existing.photo
        ? existing
        : photoForBasic(existing, scan.piece)
      : {
          ...draft,
          tagSuggestion: undefined,
          name: draft.name.trim(),
          color: draft.color.trim(),
          material: draft.material.trim(),
        }
    try {
      if (shopping) {
        // Checking a find is ephemeral. Upload media only on buy, wishlist or skip.
        save(piece, scan.model)
        return
      }
      // Updating an existing piece keeps its own photo, price and labels.
      // Replace any old scan descriptors together with the model.
      const saved = await saveScan(
        scan.model ? { ...piece, scanAppearance: scan.piece.scanAppearance } : piece,
        scan.model,
      )
      save(saved)
    } catch (error) {
      busy.current = false
      setSaving(false)
      fail(saveProblem(error, 'Couldn’t save this scan. Check your connection and try again.'))
    }
  }
  const details = (
    <View style={{ gap: 10, padding: 12, borderRadius: 15, borderWidth: 1, borderColor: line }}>
      <Tap
        disabled={saving}
        label="Edit scan details"
        on={() => edit(!editing)}
        style={[row, { gap: 10 }]}
      >
        <View style={{ width: 42, height: 44 }}>
          <Photo item={draft} />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <T f="s" size={16}>
            {draft.name || 'Name this piece'}
          </T>
          <T size={13} color={muted}>
            {[draft.category, fabricLabel(draft), draft.style].filter(Boolean).join(' · ')}
          </T>
        </View>
        {editing ? <ChevronUp size={17} color={accent} /> : <Pencil color={accent} size={16} />}
      </Tap>
      {showAlternatives && alternatives && (
        <View style={[row, { gap: 7, flexWrap: 'wrap' }]}>
          {alternatives.map((tag) => {
            const selected = tag.name === draft.name
            const base = tag.name.startsWith(scan.piece.color + ' ')
              ? tag.name.slice(scan.piece.color.length + 1)
              : tag.name
            return (
              <Tap
                key={tag.name}
                label={'Use ' + tag.name}
                disabled={saving}
                selected={selected}
                on={() => {
                  if (!selected)
                    update({
                      name: tag.name,
                      category: tag.category,
                      buttonFront: tag === scan.piece ? scan.piece.buttonFront : undefined,
                    })
                }}
                style={[
                  row,
                  center,
                  {
                    flexGrow: 1,
                    flexBasis: 100,
                    gap: 4,
                    minHeight: 40,
                    paddingHorizontal: 7,
                    borderRadius: 12,
                    backgroundColor: selected ? lilac : tile,
                  },
                ]}
              >
                {selected && <Check size={15} color={accent} />}
                <T
                  color={selected ? accent : muted}
                  style={{ flexShrink: 1, textAlign: 'center' }}
                  f="s"
                  size={14}
                >
                  {base.charAt(0).toUpperCase() + base.slice(1)}
                </T>
              </Tap>
            )
          })}
        </View>
      )}
    </View>
  )
  const changeSource = (
    <View style={[row, { justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 10 }]}>
      <Tap
        disabled={saving}
        label={single ? 'Choose another frame' : guided ? 'Review captured views' : 'Adjust this video'}
        on={() => adjust({ draft, attach })}
        style={[row, { alignSelf: 'flex-start', gap: 6, minHeight: 44 }]}
      >
        {single || guided ? <Camera size={17} color={accent} /> : <Scissors size={17} color={accent} />}
        <T size={14} f="s" color={accent}>
          {single ? 'Change frame' : guided ? 'Review views' : compact ? 'Adjust' : 'Adjust video'}
        </T>
      </Tap>
      <Tap
        disabled={saving}
        label="Scan again"
        style={[row, center, { gap: 6, minHeight: 44 }]}
        on={() => confirmExit(start)}
      >
        <Video size={17} color={accent} />
        <T size={14} f="s" color={accent}>
          {compact ? 'Rescan' : 'Scan again'}
        </T>
      </Tap>
      {compact && (
        <Tap label="Export 3D scan" on={() => showExport(true)} style={[row, { gap: 6, minHeight: 44 }]}>
          <Download size={17} color={accent} />
          <T f="s" size={14} color={accent}>
            Export
          </T>
        </Tap>
      )}
    </View>
  )
  return (
    <>
      {bytes ? (
        <GarmentViewer
          compact
          captures={scan.captures}
          bytes={bytes}
          label={existing?.name || draft.name || 'Scanned garment'}
          fallback={photo}
        />
      ) : short ? null : (
        photo
      )}
      {target ? (
        <View style={[row, { gap: 12 }]}>
          <View style={{ height: 55, width: 50 }}>
            <Photo item={target} />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <T f="s" size={17}>
              {target.name}
            </T>
            <T color={muted} size={14}>
              {target.modelId
                ? 'Saving replaces the existing 3D view.'
                : target.photo
                  ? 'Your photo and details stay the same.'
                  : 'The front view will replace the reference image.'}
            </T>
          </View>
        </View>
      ) : (
        <>
          {short ? (
            <View style={[row, { gap: 12 }]}>
              {photo}
              <View style={{ flex: 1, gap: 4 }}>
                {details}
                {changeSource}
              </View>
            </View>
          ) : (
            details
          )}
          {editing && (
            <View pointerEvents={saving ? 'none' : 'auto'} style={{ gap: 14 }}>
              <Field
                label="Name"
                text="Burgundy cardigan"
                value={draft.name}
                on={(name) => update({ name })}
              />
              <CategoryChoice active={draft.category} on={(category) => update({ category })} />
              <PhotoDetails draft={draft} update={update} />
            </View>
          )}
          {!!similar.length && (
            <View style={{ gap: 7 }}>
              <T f="s" size={15}>
                Already in your wardrobe?
              </T>
              <T size={14} color={muted}>
                {bytes
                  ? 'Choose an item to attach this view or save a new piece.'
                  : 'Add the photo to your basic or save a separate item.'}
              </T>
              {similar.map((p) => (
                <Tap
                  key={p.id}
                  disabled={saving}
                  label={'Attach to ' + p.name}
                  selected={existing?.id === p.id}
                  on={() => choose(attach === p.id ? undefined : p.id)}
                  style={[
                    row,
                    {
                      gap: 11,
                      padding: 10,
                      borderRadius: 13,
                      backgroundColor: existing?.id === p.id ? lilac : tile,
                    },
                  ]}
                >
                  <View style={{ width: 40, height: 44 }}>
                    <Photo item={p} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T f="s" size={15}>
                      {p.name}
                    </T>
                    <T size={13} color={muted}>
                      {!bytes
                        ? 'Replace the reference image'
                        : p.modelId
                          ? 'Replace 3D view'
                          : p.template
                            ? 'Use front photo and 3D view'
                            : 'Keep current photo and details'}
                    </T>
                  </View>
                  {existing?.id === p.id && <Check size={18} color={accent} />}
                </Tap>
              ))}
            </View>
          )}
        </>
      )}
      {!short && (
        <View style={{ gap: 4 }}>
          <T size={14} color={muted} style={{ lineHeight: 20 }}>
            {bytes
              ? (scan.views === frameCount - 1
                  ? scan.views +
                    ' angles from ' +
                    frameCount +
                    ' frames. The last frame closes the turn.'
                  : scan.views + ' views.') +
                (scan.piece.scanAppearance?.back ? ' Both sides help find matches.' : '') +
                ' This preview can’t predict fit.'
              : single
                ? 'Using frame ' +
                  (photoIndex + 1) +
                  ' as a photo. You can still choose another frame or make a 3D model.'
                : scan.views > 1
                  ? !guided
                    ? 'The views didn’t line up. Adjust the video to retry 3D or use the front photo.'
                    : scanIssues.shape +
                      (shopping
                        ? ' We’ll check the front photo.'
                        : ' You can save the front photo on its own.')
                  : shopping
                    ? 'We’ll check the front photo.'
                    : 'Only the front photo will be saved.'}
          </T>
          {changeSource}
        </View>
      )}
      {bytes && !compact && <ExportModel bytes={bytes} name={existing?.name || draft.name} />}
      {bytes && exporting && (
        <Sheet title="Export 3D scan" close={() => showExport(false)}>
          <T color={muted} style={{ lineHeight: 21 }}>
            Save a rotating video or download the 3D file. Exporting won’t add the scan to your wardrobe.
          </T>
          <ExportModel bytes={bytes} name={existing?.name || draft.name} />
        </Sheet>
      )}
      <SheetFooter>
        <View style={{ gap: 8 }}>
          {shopping && bytes && (
            <T color={muted} size={13} style={{ lineHeight: 18 }}>
              Save the find to keep its photo and 3D view.
            </T>
          )}
          {!!failed && (
            <T color="#914029" size={14}>
              {failed}
            </T>
          )}
          <Action
            label={actionLabel()}
            icon={Check}
            disabled={!ready || saving}
            caption={saving ? 'Saving…' : !ready ? 'Add a name to save' : undefined}
            on={keep}
          />
        </View>
      </SheetFooter>
    </>
  )
}
