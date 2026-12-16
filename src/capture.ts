import { Platform } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator'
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
      | 'category'
      | 'color'
      | 'style'
      | 'material'
      | 'materialEstimated'
      | 'buttonFront'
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
): Promise<Capture | undefined> {
  if (!requirePhotoAccount()) return
  if (camera && Platform.OS !== 'web' && !(await ImagePicker.requestCameraPermissionsAsync()).granted)
    throw new Error('Allow camera access in settings or choose a photo instead.')
  const result = await (camera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync)({
    mediaTypes: ['images'],
    quality: 1,
    cameraType: ImagePicker.CameraType.back,
  })
  if (result.canceled) return
  start()
  const asset = result.assets[0]
  try {
    return await identify(asset, preview, auto, active, signal)
  } finally {
    if (Platform.OS === 'web' && asset.uri.startsWith('blob:')) URL.revokeObjectURL(asset.uri)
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
) {
  if (!requirePhotoAccount()) return []
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    quality: 1,
  })
  if (result.canceled) return
  const photos: BatchPhoto[] = []
  try {
    // Analyze one at a time to avoid queuing large originals on the device and server.
    for (const [index, asset] of result.assets.entries()) {
      if (!active()) return
      progress(index + 1, result.assets.length, photos.slice())
      try {
        if (Platform.OS === 'web' && !asset.width) throw new Error('Unreadable image')
        const shot = await identify(asset, preview, true, active, undefined, check)
        if (!active()) return
        photos.push(...batchPhotos(shot))
      } catch {
        photos.push({ included: false })
      }
    }
    return photos
  } finally {
    if (Platform.OS === 'web') {
      for (const asset of result.assets)
        if (asset.uri.startsWith('blob:')) URL.revokeObjectURL(asset.uri)
    }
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
    const image = new window.Image()
    image.src = uri
    await image.decode()
    return await identify(
      {
        uri,
        width: image.naturalWidth,
        height: image.naturalHeight,
        mimeType: file.type,
      },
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
): Promise<Capture> {
  if (active && !active()) throw new Error('Selection cancelled')
  const max = Math.max(a.width, a.height)
  const png = a.mimeType === 'image/png' || a.mimeType === 'image/webp'
  const image = await manipulateAsync(
    a.uri,
    max > 1200 ? [{ resize: a.width > a.height ? { width: 1200 } : { height: 1200 } }] : [],
    { compress: 0.9, base64: true, format: png ? SaveFormat.PNG : SaveFormat.JPEG },
  )
  if (!image.base64 || !image.width || !image.height) throw new Error('Unreadable image')
  if (active && !active()) throw new Error('Selection cancelled')
  const original = 'data:image/' + (png ? 'png' : 'jpeg') + ';base64,' + image.base64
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
export async function uprightLayers(source: Capture) {
  const { upright, cutout, crop, isolation } = source
  if (!upright || !cutout) throw new Error('Missing rotation or cutout')
  const rotate = async (uri: string) => {
    const result = await manipulateAsync(uri, [{ rotate: upright * 90 }], {
      format: SaveFormat.PNG,
      base64: true,
      compress: 1,
    })
    if (!result.base64) throw new Error('Could not rotate photo')
    return 'data:image/png;base64,' + result.base64
  }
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

export async function reanalyzeCrop(
  source: Capture,
  bounds: Bounds,
  manual = false,
  turns = 0,
): Promise<Capture> {
  if (!canCrop(source)) throw new Error('Original photo unavailable')
  const crop = cropPixels(bounds, source.size)
  const full = crop.width === source.size.width && crop.height === source.size.height
  const orientationSet = source.orientationSet || turns !== (source.crop?.turns ?? 0)
  if (full && source.cutoutOnly) throw new Error('Frame one item first')
  let image = source.original
  if (!full || turns) {
    const edits = [...(full ? [] : [{ crop }]), ...(turns ? [{ rotate: 90 * turns }] : [])]
    const result = await manipulateAsync(source.original, edits, {
      format: SaveFormat.PNG,
      base64: true,
      compress: 1,
    })
    if (!result.base64) throw new Error('Empty crop')
    image = 'data:image/png;base64,' + result.base64
  }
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
  const { piece: detected, isolation, suggestions, upright } = await analyzePhoto(image)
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
