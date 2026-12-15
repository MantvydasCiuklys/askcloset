import React, { useEffect, useRef, useState } from 'react'
import { View, Linking, useWindowDimensions } from 'react-native'
import { canCrop, capture, captureMany, type BatchPhoto, type Capture } from './capture'
import * as Crypto from 'expo-crypto'
import { WardrobeStart, ScanStart } from './WardrobeStart'
import { scanWardrobe } from './scan'
import type { Size } from './cropGeometry'
import { PhotoProgress } from './PhotoProgress'
import { reviewBatch } from './batchDuplicates'
import { basicCatalog, basicName } from './basics'
import { matchingBasic, photoForBasic } from './basicPhotos'
import { Crop } from './Crop'
import { BatchReview } from './BatchReview'
import {
  ArrowLeft,
  Camera,
  Images,
  Check,
  MapPin,
  Trash2,
  CopyPlus,
  Crop as CropIcon,
} from 'lucide-react-native'
import {
  Field,
  SheetFooter,
  Photo,
  Action,
  Tap,
  Tags,
  T,
  accent,
  tile,
  line,
  muted,
  center,
  row,
} from './ui'
import {
  Piece,
  Data,
  Weather,
  isPersonal,
  canButton,
  hasButtons,
  categories,
  conditions,
  styles,
} from './stylist'
import { deletePhoto, lookup, upload, weatherAt } from './service'

type EditorProps = {
  item?: Piece
  onBatch?: (pieces: Piece[]) => void
  owned?: Piece[]
  startCrop?: boolean
  startScan?: boolean
  startOutfit?: boolean
  basics?: () => void
  replace?: Piece
} & (
  | { check: Capture; on: (p: Piece, revised: Capture) => void }
  | { check?: undefined; on: (p: Piece) => void }
)

export function Editor(props: EditorProps) {
  const { item, check, onBatch, replace, owned = [] } = props
  const { width } = useWindowDimensions()
  const [scanMode, setScanMode] = useState<'flat' | 'outfit' | undefined>(
    props.startOutfit ? 'outfit' : props.startScan ? 'flat' : undefined,
  )
  const [preview, setPreview] = useState<string>()
  const [progress, setProgress] = useState<{ current: number; total: number }>()
  const [unidentified, setUnidentified] = useState<Capture>()
  const [extra, setExtra] = useState<Capture>()
  const [batch, setBatch] = useState<BatchPhoto[]>([])
  // Keep the original hidden after returning from a crop or detail edit.
  const [scanView, setScanView] = useState({ visible: true, page: 0 })
  const [editing, setEditing] = useState<number>()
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
  function showPhoto(result: Capture) {
    setSource(result)
    // Keep references in saved looks, the owner's labels and laundry status.
    setDraft(replace ? photoForBasic(replace, result.piece) : result.piece)
    warn('')
    setCropping(false)
  }
  function retryScan(photo?: Capture) {
    if (photo?.cutoutOnly) setScanMode('outfit')
    setUnidentified(photo)
    warn('We couldn’t separate the pieces. Crop one garment or try individual photos.')
  }
  async function scan(camera: boolean) {
    warn('')
    try {
      let frame: { original: string; size: Size } | undefined
      const results = await scanWardrobe(
        camera,
        () => {
          setUnidentified(undefined)
          working(scanMode === 'outfit' ? 'Separating your outfit…' : 'Finding each piece…')
        },
        scanMode,
        (original, size) => {
          frame = { original, size }
          if (active.current) setPreview(original)
        },
      )
      if (!active.current || !results) return
      if (results.length) setBatch(results)
      else if (!frame) retryScan()
      else
        retryScan({
          ...frame,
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
    } catch (e) {
      if (active.current) warn(e instanceof Error ? e.message : 'Couldn’t scan this photo. Try again.')
    } finally {
      if (active.current) {
        setPreview(undefined)
        working('')
      }
    }
  }
  async function pickMany() {
    warn('')
    try {
      const results = await captureMany(
        (current, total) => {
          working(`Checking photo ${current} of ${total}`)
          setProgress({ current, total })
        },
        () => active.current,
      )
      if (results && active.current) {
        const only = !batch.length && results.length === 1 ? results[0].capture : undefined
        if (only?.cutoutOnly && !only.cutout) return retryScan(only)
        setBatch([...batch, ...results])
      }
    } catch {
      warn('Couldn’t open the photo library. Try choosing your photos again.')
    } finally {
      if (active.current) {
        setProgress(undefined)
        working('')
      }
    }
  }
  function reviewPhoto(index: number) {
    const shot = batch[index].capture
    if (!shot) return
    setEditing(index)
    showPhoto(shot)
    if (shot.cutoutOnly && !shot.cutout) setCropping(true)
  }
  function backToPhotos() {
    setDraft(undefined)
    setCropping(false)
    setEditing(undefined)
    setSource(undefined)
    warn('')
  }
  async function pick(camera: boolean, append = false) {
    warn('')
    try {
      const result = await capture(
        camera,
        () => working('Identifying your piece…'),
        setPreview,
        !!onBatch && !replace && !item,
      )
      if (!result || !active.current) return
      if (!append && result.cutoutOnly && !result.cutout) return retryScan(result)
      if (append || (onBatch && (result.outfit || result.cutoutOnly))) {
        const previous =
          source && draft
            ? [{ capture: { ...source, piece: confirmed(draft) }, included: !!draft.name.trim() }]
            : batch
        const additions = (result.outfit ?? [result]).map((shot) => ({
          capture: shot,
          included: !!shot.piece.name.trim(),
        }))
        setBatch([...previous, ...additions])
        backToPhotos()
        return
      }
      if (onBatch && owned.length) {
        const shots = [{ capture: result, included: true }]
        const [review] = reviewBatch(shots, owned, lookup)
        if (review.match || review.duplicate) {
          setBatch(shots)
          return
        }
      }
      showPhoto(result)
    } catch (error) {
      warn(
        error instanceof Error && error.message.startsWith('Allow camera')
          ? error.message
          : 'Couldn’t open that photo. Try a JPEG or PNG.',
      )
    } finally {
      setPreview(undefined)
      working('')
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
    if (!draft?.name.trim() || (source?.cutoutOnly && !source.cutout)) return
    const piece = confirmed(draft)
    if (item?.template && item.name === piece.name && piece.color && piece.color !== item.color) {
      const basic = basicCatalog.find((b) => b.template === item.template)
      if (basic && item.name === basicName(basic, item.color)) piece.name = basicName(basic, piece.color)
    }
    if (editing !== undefined) {
      const target = batch[editing].replaceId
      const replaceId = target && matchingBasic(piece, owned)?.id === target ? target : undefined
      setBatch(
        batch.map((entry, index) =>
          index === editing && source
            ? {
                capture: { ...source, piece },
                included: entry.included || !entry.capture?.piece.name.trim(),
                replaceId,
              }
            : entry,
        ),
      )
      backToPhotos()
      return
    }
    if (props.check) {
      props.on(piece, { ...(source ?? props.check), piece })
      return
    }
    working('Saving your item…')
    try {
      const photo = draft.photo?.startsWith('data:') ? await upload(draft.photo) : draft.photo
      if (active.current) props.on({ ...piece, photo })
      else if (photo && photo !== draft.photo) await deletePhoto(photo)
    } catch {
      warn('Couldn’t save the photo. Check the connection and try again.')
    } finally {
      working('')
    }
  }
  if (cropping && canCrop(source))
    return (
      <Crop
        source={source}
        done={showPhoto}
        cancel={source.cutoutOnly && !source.cutout && !check ? backToPhotos : () => setCropping(false)}
      />
    )
  if (busy) return <PhotoProgress status={busy} preview={preview} progress={progress} />
  if (canCrop(extra)) {
    return (
      <Crop
        source={{ ...extra, crop: undefined }}
        cancel={() => setExtra(undefined)}
        done={(shot) => {
          const piece = { ...shot.piece, id: Crypto.randomUUID() }
          setBatch([...batch, { capture: { ...shot, piece }, included: true }])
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
        owned={owned}
        photos={batch}
        update={setBatch}
        edit={reviewPhoto}
        back={() => {
          warn('')
          setBatch([])
          setScanView({ visible: true, page: 0 })
        }}
        onBatch={onBatch}
        errorText={error}
        scanned={!!scanMode}
        scanView={scanView}
        setScanView={setScanView}
        addExtra={setExtra}
        camera={() => pick(true, true)}
        library={pickMany}
      />
    )
  }
  return (
    <>
      {editing !== undefined && (
        <Tap label="Back to photos" on={backToPhotos} style={[row, { gap: 7 }]}>
          <ArrowLeft color={accent} size={16} />
          <T f="m" color={accent}>
            Back to photos
          </T>
        </Tap>
      )}
      {!!error && <T color="#904530">{error}</T>}
      {unidentified && canCrop(unidentified) && (
        <Action secondary icon={CropIcon} label="Crop one piece" on={() => setExtra(unidentified)} />
      )}
      {!clean && canCrop(source) && !source.piece.name && (
        <T color={muted} size={14}>
          {source.cutoutOnly
            ? 'We couldn’t isolate a garment. Crop around one piece and leave faces outside the frame.'
            : 'We couldn’t identify this photo. Crop around one item or enter the details manually.'}
        </T>
      )}
      {draft ? (
        <>
          <View style={{ backgroundColor: tile, height: 174, borderRadius: 17, padding: 12 }}>
            <Photo key={draft.photo} item={draft} shadow={!!clean && draft.photo === clean} />
          </View>
          {!item && source && (canCrop(source) || clean) && (
            <View
              style={[
                row,
                { justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 14, marginVertical: -7 },
              ]}
            >
              {canCrop(source) && (
                <Tap
                  label="Crop photo"
                  on={() => setCropping(true)}
                  style={[row, { gap: 6, minHeight: 38 }]}
                >
                  <CropIcon size={16} color={accent} />
                  <T color={accent} f="s" size={14}>
                    Crop photo
                  </T>
                </Tap>
              )}
              {!check && editing === undefined && (
                <Tap
                  label="Choose another photo"
                  style={[center, { minHeight: 38 }]}
                  on={() => {
                    setDraft(undefined)
                    warn('')
                    setSource(undefined)
                  }}
                >
                  <T color={accent} f="m" size={14}>
                    Change photo
                  </T>
                </Tap>
              )}
              {!!clean && !!uncut && !source.cutoutOnly && (
                <Tap
                  label="Toggle background"
                  style={[center, { minHeight: 38 }]}
                  on={() => setDraft({ ...draft, photo: draft.photo === clean ? uncut : clean })}
                >
                  <T color={accent} f="m" size={14}>
                    {draft.photo === clean
                      ? source.crop
                        ? 'Keep background'
                        : 'Use original'
                      : 'Remove background'}
                  </T>
                </Tap>
              )}
            </View>
          )}
          {!item && !check && clean && (
            <T color={muted} size={14}>
              Review the suggested details before saving.
            </T>
          )}
          <Field
            label="Name"
            value={draft.name}
            on={(name) => setDraft({ ...draft, name })}
            text="Item name"
          />
          <T size={14} f="s" style={{ marginBottom: -9 }}>
            Category
          </T>
          <Tags
            list={categories}
            active={draft.category}
            on={(category) => setDraft({ ...draft, category })}
          />
          <View style={[row, { gap: 12 }]}>
            <View style={{ flex: 1 }}>
              <Field label="Color" value={draft.color} on={(color) => setDraft({ ...draft, color })} />
            </View>
            <View style={{ flex: 1 }}>
              <Field
                label="Material"
                value={draft.material}
                on={(material) => setDraft({ ...draft, material })}
              />
            </View>
          </View>
          <T size={14} f="s" style={{ marginBottom: -9 }}>
            Style
          </T>
          <Tags
            list={styles.slice(1)}
            active={draft.style}
            on={(style) => setDraft({ ...draft, style })}
          />
          {canButton(draft) && (
            <Tap
              label="Button front"
              selected={hasButtons(draft)}
              on={() => setDraft({ ...draft, buttonFront: !hasButtons(draft) })}
              style={[row, { gap: 9, minHeight: 36 }]}
            >
              <View
                style={[
                  center,
                  {
                    width: 21,
                    height: 21,
                    borderRadius: 6,
                    borderWidth: 1,
                    borderColor: hasButtons(draft) ? accent : line,
                    backgroundColor: hasButtons(draft) ? accent : 'white',
                  },
                ]}
              >
                {hasButtons(draft) && <Check size={15} strokeWidth={2.5} color="white" />}
              </View>
              <T f="m" size={15}>
                Button front
              </T>
            </Tap>
          )}
          <SheetFooter>
            <View style={{ gap: 10 }}>
              {onBatch && editing === undefined && !!source && (
                <Action icon={Camera} secondary label="Take another" on={() => pick(true, true)} />
              )}
              <Action
                icon={Check}
                label={
                  editing !== undefined
                    ? 'Done editing'
                    : check
                      ? 'Check against wardrobe'
                      : item
                        ? 'Save changes'
                        : replace
                          ? 'Save photo'
                          : 'Add to wardrobe'
                }
                on={save}
                disabled={!draft.name.trim() || (!!source?.cutoutOnly && !clean)}
              />
            </View>
          </SheetFooter>
        </>
      ) : scanMode ? (
        <ScanStart
          pick={scan}
          mode={scanMode}
          back={() => {
            warn('')
            setUnidentified(undefined)
            setScanMode(undefined)
          }}
        />
      ) : (
        <>
          <View style={{ gap: 8 }}>
            <T f="s" size={17}>
              {replace ? replace.name : 'Single items or outfits'}
            </T>
            <T size={14} color={muted} style={{ lineHeight: 20 }}>
              {replace
                ? 'Swap the reference image for your photo. Your saved outfits and plans will stay together.'
                : 'We’ll separate the clothes and suggest details. Crop out faces before uploading.'}
            </T>
          </View>
          <View style={{ gap: 10 }}>
            <View style={[row, { gap: 9 }]}>
              <Action
                icon={Camera}
                label="Take a photo"
                caption={width < 380 ? 'Camera' : undefined}
                on={() => pick(true)}
                style={{ flex: 1, paddingHorizontal: 5 }}
              />
              <Action
                icon={Images}
                secondary
                label="Choose photo"
                caption={width < 380 ? 'Library' : undefined}
                on={() => pick(false)}
                style={{ flex: 1, paddingHorizontal: 5 }}
              />
            </View>
            {onBatch && <Action secondary icon={CopyPlus} label="Add multiple photos" on={pickMany} />}
          </View>
          {onBatch && props.basics && (
            <View style={{ gap: 11 }}>
              <View style={[row, { gap: 13 }]}>
                <T f="s" size={15}>
                  More ways to add
                </T>
                <View style={{ flex: 1, backgroundColor: line, height: 1 }} />
              </View>
              <WardrobeStart
                basics={props.basics}
                scan={() => {
                  warn('')
                  setScanMode('flat')
                }}
                outfit={() => {
                  warn('')
                  setScanMode('outfit')
                }}
              />
            </View>
          )}
        </>
      )}
    </>
  )
}
export function Profile({ data, on, clear }: { data: Data; on: (d: Data) => void; clear: () => void }) {
  const [name, set] = useState(data.name)
  const [preference, choose] = useState(data.preference)
  return (
    <>
      <Field label="First name" text="Optional" value={name} on={(v) => set(v.slice(0, 20))} />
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
          {data.items.filter(isPersonal).length} personal items ·{' '}
          {data.items.filter((p) => !isPersonal(p)).length} samples
        </T>
        {data.items.some((p) => !isPersonal(p)) && (
          <Action secondary danger label="Clear sample wardrobe" icon={Trash2} on={clear} />
        )}
      </View>
    </>
  )
}
export function WeatherForm({ weather, on }: { weather: Weather; on: (w: Weather) => void }) {
  const [temp, set] = useState(String(weather.temp))
  const [condition, choose] = useState(weather.condition)
  const [city, setCity] = useState(weather.city ?? '')
  const [error, warn] = useState('')
  const [busy, working] = useState(false)
  const valid =
    temp.trim() !== '' && Number.isFinite(Number(temp)) && Number(temp) >= -70 && Number(temp) <= 60
  async function update() {
    working(true)
    warn('')
    try {
      on(await weatherAt(city.trim()))
    } catch {
      warn('Unable to get weather. Check the city name or set conditions manually.')
    } finally {
      working(false)
    }
  }
  return (
    <>
      <Field label="City" text="Enter your city" value={city} on={setCity} />
      <Action
        label={busy ? 'Checking weather…' : 'Use current weather'}
        disabled={busy || !city.trim()}
        icon={MapPin}
        on={update}
      />
      {error && (
        <T color="#904530" size={14}>
          {error}
        </T>
      )}
      <Tap label="Weather data by Open-Meteo" on={() => Linking.openURL('https://open-meteo.com/')}>
        <T color={muted} size={13} style={{ textAlign: 'center' }}>
          Weather by Open-Meteo ↗
        </T>
      </Tap>
      <View style={{ borderTopWidth: 1, borderTopColor: line, paddingTop: 16, gap: 15 }}>
        <T f="h" size={21}>
          Set manually
        </T>
        <Field label="Temperature (°C)" value={temp} numeric on={set} />
        {!valid && (
          <T color="#904530" size={14}>
            Enter a temperature between −70 and 60°C.
          </T>
        )}
        <Tags list={conditions} active={condition} on={choose} />
        <Action
          label="Apply conditions"
          secondary
          disabled={!valid || busy}
          icon={Check}
          on={() => on({ temp: Number(temp), condition })}
        />
      </View>
    </>
  )
}
