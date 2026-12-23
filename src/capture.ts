import { Platform } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import { takeStillPhoto } from './stillCamera'
import { encodePhoto } from './encodePhoto'
import { releasePhoto } from './photoFiles'
import { photoPicker } from './photoPicker'
import type { RecoveredSelection } from './pickerRecovery'
import * as Crypto from 'expo-crypto'
import { regionCaptures, type Region } from './scan'
import { api, analyzePhoto, recognizedPhoto, type Recognition, requirePhotoAccount } from './service'
import type { Piece } from './stylist'
import { cropPixels, fullPhoto, rotateBounds, type Bounds, type Size } from './cropGeometry'

export type Capture = {
  piece: Piece
  original: string
  // Shopping scans stay in the active session until explicitly saved.
  pendingModel?: string
  cutoutOnly?: boolean
  // A review hint belongs to this proposed crop, never to the saved piece.
  reviewCrop?: boolean
  issue?: 'unclear' | 'service'
  outfit?: Capture[]
  size?: Size
  cutout?: string
  isolation?: Bounds
  suggestions?: string[]
  // Suggested clockwise quarter turns. Once the user chooses an orientation,
  // a later recheck of the same item should not ask them to rotate it again.
  upright?: Recognition['upright']
  orientationSet?: boolean
  edits?: Partial<
    Pick<
      Piece,
      | 'name'
      | 'paidCents'
      | 'category'
      | 'color'
      | 'style'
      | 'material'
      | 'materialEstimated'
      | 'buttonFront'
      | 'note'
      | 'tagSuggestion'
      | 'template'
    >
  >
  crop?: { bounds: Bounds; image: string; turns?: number }
}
export async function capture(
  camera: boolean,
  start: () => void,
  preview?: (uri: string) => void,
  auto = false,
  active?: () => boolean,
  signal?: AbortSignal,
  purpose?: 'shopping' | 'single',
  recovered?: RecoveredSelection,
): Promise<Capture | undefined> {
  if (!requirePhotoAccount()) return
  if (
    !recovered &&
    camera &&
    Platform.OS !== 'web' &&
    !(await ImagePicker.requestCameraPermissionsAsync()).granted
  )
    throw new Error('Allow camera access in settings or choose a photo instead.')
  const result = recovered
    ? await recovered.take(purpose)
    : await photoPicker.launch(purpose, () =>
        camera
          ? takeStillPhoto(signal)
          : ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 }),
      )
  if (result.canceled) return
  const asset = result.assets[0]
  try {
    start()
    return await identify(asset, preview, auto, active, signal, undefined, recovered)
  } finally {
    releasePhoto(asset.uri, 'ImagePicker')
  }
}

export type BatchPhoto = { capture?: Capture; included: boolean; replaceId?: string }

export function batchPhotos(shot: Capture): BatchPhoto[] {
  return (shot.outfit ?? [shot]).map((capture) => ({
    capture,
    included: !capture.reviewCrop && !!capture.piece.name.trim(),
  }))
}

export type BatchCheck = (original: string, size: Size) => Promise<Capture>
export async function captureMany(
  progress: (current: number, total: number, completed: BatchPhoto[]) => void,
  active: () => boolean,
  preview?: (uri: string) => void,
  check?: BatchCheck,
  recovered?: RecoveredSelection,
) {
  if (!requirePhotoAccount()) return []
  const result = recovered
    ? await recovered.take('batch')
    : await photoPicker.launch('batch', () =>
        ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsMultipleSelection: true,
          quality: 1,
        }),
      )
  if (result.canceled) return
  const photos: BatchPhoto[] = []
  try {
    // Analyze one at a time to avoid queuing large originals on the device and server.
    for (const [index, asset] of result.assets.entries()) {
      if (!active()) return
      progress(index + 1, result.assets.length, photos.slice())
      try {
        if (Platform.OS === 'web' && !asset.width) throw new Error('Unreadable image')
        const shot = await identify(asset, preview, true, active, undefined, check, recovered)
        if (!active()) return
        photos.push(...batchPhotos(shot))
      } catch {
        photos.push({ included: false })
      }
    }
    return photos
  } finally {
    for (const asset of result.assets) releasePhoto(asset.uri, 'ImagePicker')
  }
}

// A dropped file and a pasted screenshot use the same resizing, metadata
// stripping, recognition and manual recovery as a library selection.
export async function captureFile(
  file: File,
  preview?: (uri: string) => void,
  signal?: AbortSignal,
): Promise<Capture> {
  const uri = URL.createObjectURL(file)
  try {
    return await identify(
      { uri, width: 0, height: 0, mimeType: file.type },
      preview,
      true,
      () => !signal?.aborted,
      signal,
    )
  } finally {
    URL.revokeObjectURL(uri)
  }
}

async function identify(
  a: ImagePicker.ImagePickerAsset,
  preview?: (uri: string) => void,
  auto = false,
  active?: () => boolean,
  signal?: AbortSignal,
  check?: BatchCheck,
  recovered?: RecoveredSelection,
): Promise<Capture> {
  if (active && !active()) throw new Error('Selection cancelled')
  const png = a.mimeType === 'image/png' || a.mimeType === 'image/webp'
  const image = await encodePhoto(a.uri, { limit: 1200, jpeg: !png })
  if (recovered && !(await recovered.current())) throw new Error('Selection cancelled')
  if (active && !active()) throw new Error('Selection cancelled')
  const original = image.uri
  preview?.(original)
  const size = { width: image.width, height: image.height }
  return check ? check(original, size) : identifyPhoto(original, size, auto, signal)
}

// Retry from the metadata-free preview while the user is still in the editor.
export async function identifyPhoto(
  original: string,
  size: Size,
  auto: boolean,
  signal?: AbortSignal,
): Promise<Capture> {
  let cutoutOnly = false
  try {
    if (auto) {
      const result: { outfit: Region[] } | Recognition = await (
        await api('/analyze', 'POST', { image: original.split(',')[1], mode: 'auto' }, {}, signal)
      ).json()
      if ('outfit' in result) {
        cutoutOnly = true
        const choices = regionCaptures(result.outfit, original, size, true).flatMap((r) =>
          r.capture ? [r.capture] : [],
        )
        if (!choices.length) throw new Error('No garment detected')
        return choices.length === 1 ? choices[0] : { ...choices[0], outfit: choices }
      }
      if (!result.name?.trim() || !result.photo?.startsWith('iVBOR'))
        throw new Error('No garment detected')
      return { ...recognizedPhoto(result), original, size }
    }
    const result = await analyzePhoto(original, signal)
    if (!result.piece.name?.trim() || !result.piece.photo?.startsWith('data:image/png;base64,iVBOR'))
      throw new Error('No garment detected')
    return { ...result, original, size }
  } catch (error) {
    if (signal?.aborted) throw error
    const issue =
      error instanceof Error && /No garment detected|\(422\)/.test(error.message) ? 'unclear' : 'service'
    return unrecognizedPhoto(original, size, issue, cutoutOnly)
  }
}

export function unrecognizedPhoto(
  original: string,
  size: Size,
  issue: NonNullable<Capture['issue']>,
  cutoutOnly = false,
): Capture {
  return {
    original,
    size,
    cutoutOnly,
    issue,
    piece: {
      id: Crypto.randomUUID(),
      photo: original,
      name: '',
      color: '',
      material: '',
      style: 'Casual',
      category: 'Tops',
    },
  }
}

export function canCrop(shot?: Capture): shot is Capture & { size: Size } {
  return (
    !!shot?.size &&
    !!shot.size.width &&
    !!shot.size.height &&
    shot.original.startsWith('data:image/') &&
    !!shot.piece.photo?.startsWith('data:image/')
  )
}

// Rotate the exact pixels the user has reviewed, including any brush edits.
// Crop bounds stay on the scan map. Isolation refers to the rotated crop.
async function uprightLayers(source: Capture) {
  const { upright, cutout, crop, isolation } = source
  if (!upright || !cutout) throw new Error('Missing rotation or cutout')
  const rotate = async (uri: string) => (await encodePhoto(uri, { turns: upright })).uri
  const mask = await rotate(cutout)
  // A worn garment has no background layer. Never reopen the person's photo.
  const background = source.cutoutOnly ? cutout : (crop?.image ?? source.original)
  return {
    cutout: mask,
    isolation: !source.cutoutOnly && isolation ? rotateBounds(isolation, upright) : undefined,
    crop: {
      bounds: crop?.bounds ?? fullPhoto,
      image: background === cutout ? mask : await rotate(background),
      turns: ((crop?.turns ?? 0) + upright) % 4,
    },
    upright: undefined,
    orientationSet: true,
  }
}

// A rotation may change which garment the model recognizes. Recheck only
// the corrected cutout, keep hand-edited labels and retain the original mask.
// A lost connection should never undo the turn or re-use stale visual data.
export async function correctOrientation(
  source: Capture,
  signal: AbortSignal,
  onPreview: (image: string) => void,
  {
    draft = source.piece,
    background = false,
    replacing = false,
  }: { draft?: Piece; background?: boolean; replacing?: boolean } = {},
) {
  const layers = await uprightLayers(source)
  if (signal.aborted) throw new Error('Rotation cancelled')
  onPreview(layers.cutout)
  const result = await analyzePhoto(layers.cutout, signal).catch(() => undefined)
  if (signal.aborted) throw new Error('Rotation cancelled')
  const fresh = result?.piece.name?.trim() ? result.piece : undefined
  const piece = {
    ...(fresh && !replacing ? fresh : draft),
    ...source.edits,
    id: draft.id,
    photo: background ? layers.crop.image : layers.cutout,
    visual: fresh?.visual,
    appearance: fresh?.appearance,
  }
  const suggestions = fresh?.category === piece.category ? result?.suggestions : undefined
  const shot: Capture = { ...source, ...layers, piece: replacing && fresh ? fresh : piece, suggestions }
  return { shot, piece, refreshed: !!fresh }
}

export async function reanalyzeCrop(
  source: Capture,
  bounds: Bounds,
  manual = false,
  turns = 0,
  signal?: AbortSignal,
): Promise<Capture> {
  if (!canCrop(source)) throw new Error('Original photo unavailable')
  const crop = cropPixels(bounds, source.size)
  const full = crop.width === source.size.width && crop.height === source.size.height
  const orientationSet = source.orientationSet || turns !== (source.crop?.turns ?? 0)
  if (full && source.cutoutOnly) throw new Error('Frame one item first')
  let image = source.original
  if (!full || turns) {
    image = (await encodePhoto(source.original, { crop: full ? undefined : crop, turns })).uri
  }
  if (signal?.aborted) throw new Error('Crop cancelled')
  if (manual) {
    if (source.cutoutOnly || full) throw new Error('Frame one item first')
    return {
      ...source,
      issue: undefined,
      piece: {
        ...source.piece,
        visual: undefined,
        appearance: undefined,
        tagSuggestion: undefined,
        photo: image,
      },
      cutout: undefined,
      isolation: undefined,
      suggestions: undefined,
      upright: undefined,
      orientationSet,
      crop: { bounds, image, turns },
    }
  }
  const { piece: detected, isolation, suggestions, upright } = await analyzePhoto(image, signal)
  if (!detected.name?.trim() || !detected.photo?.startsWith('data:image/png;base64,iVBOR'))
    throw new Error('No garment detected')
  return {
    ...source,
    issue: undefined,
    reviewCrop: undefined,
    piece: { ...detected, id: source.piece.id },
    cutout: detected.photo,
    suggestions,
    upright: orientationSet ? undefined : upright,
    orientationSet,
    isolation: source.cutoutOnly ? undefined : isolation,
    crop:
      full && !turns ? undefined : { bounds, image: source.cutoutOnly ? detected.photo : image, turns },
  }
}
