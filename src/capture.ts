import { Platform } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator'
import * as Crypto from 'expo-crypto'
import { regionCaptures, type Region } from './scan'
import { api, analyze, requirePhotoAccount } from './service'
import type { Piece } from './stylist'
import { cropPixels, type Bounds, type Size } from './cropGeometry'

export type Capture = {
  piece: Piece
  original: string
  cutoutOnly?: boolean
  outfit?: Capture[]
  size?: Size
  cutout?: string
  crop?: { bounds: Bounds; image: string }
}
export async function capture(
  camera: boolean,
  start: () => void,
  preview?: (uri: string) => void,
  auto = false,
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
    return await identify(asset, preview, auto)
  } finally {
    if (Platform.OS === 'web' && asset.uri.startsWith('blob:')) URL.revokeObjectURL(asset.uri)
  }
}

export type BatchPhoto = { capture?: Capture; included: boolean; replaceId?: string }

export async function captureMany(
  progress: (current: number, total: number) => void,
  active: () => boolean,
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
      progress(index + 1, result.assets.length)
      try {
        if (Platform.OS === 'web' && !asset.width) throw new Error('Unreadable image')
        const shot = await identify(asset, undefined, true)
        for (const piece of shot.outfit ?? [shot]) {
          photos.push({ capture: piece, included: !!piece.piece.name.trim() })
        }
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
export async function captureFile(file: File, preview?: (uri: string) => void): Promise<Capture> {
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
    )
  } finally {
    URL.revokeObjectURL(uri)
  }
}

async function identify(
  a: ImagePicker.ImagePickerAsset,
  preview?: (uri: string) => void,
  auto = false,
): Promise<Capture> {
  const max = Math.max(a.width, a.height)
  const png = a.mimeType === 'image/png' || a.mimeType === 'image/webp'
  const image = await manipulateAsync(
    a.uri,
    max > 1200 ? [{ resize: a.width > a.height ? { width: 1200 } : { height: 1200 } }] : [],
    { compress: 0.9, base64: true, format: png ? SaveFormat.PNG : SaveFormat.JPEG },
  )
  const original = 'data:image/' + (png ? 'png' : 'jpeg') + ';base64,' + image.base64
  preview?.(original)
  const size = { width: image.width, height: image.height }
  let cutoutOnly = false
  try {
    if (auto) {
      const result: { outfit: Region[] } | (Omit<Piece, 'id'> & { photo: string }) = await (
        await api('/analyze', 'POST', { image: image.base64, mode: 'auto' })
      ).json()
      if ('outfit' in result) {
        cutoutOnly = true
        const choices = regionCaptures(result.outfit, original, size, true).flatMap((r) =>
          r.capture ? [r.capture] : [],
        )
        if (!choices.length) throw new Error('No garment detected')
        return choices.length === 1 ? choices[0] : { ...choices[0], outfit: choices }
      }
      const piece = {
        ...result,
        id: Crypto.randomUUID(),
        photo: 'data:image/png;base64,' + result.photo,
      }
      return { piece, cutout: piece.photo, original, size }
    }
    const piece = await analyze(original)
    return { piece, cutout: piece.photo, original, size }
  } catch {
    return {
      original,
      size,
      cutoutOnly,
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

export async function reanalyzeCrop(source: Capture, bounds: Bounds): Promise<Capture> {
  if (!canCrop(source)) throw new Error('Original photo unavailable')
  const crop = cropPixels(bounds, source.size)
  const full = crop.width === source.size.width && crop.height === source.size.height
  if (full && source.cutoutOnly) throw new Error('Frame one item first')
  let image = source.original
  if (!full) {
    const result = await manipulateAsync(source.original, [{ crop }], {
      format: SaveFormat.PNG,
      base64: true,
      compress: 1,
    })
    if (!result.base64) throw new Error('Empty crop')
    image = 'data:image/png;base64,' + result.base64
  }
  const detected = await analyze(image)
  if (!detected.name?.trim() || !detected.photo?.startsWith('data:image/png;base64,iVBOR'))
    throw new Error('No garment detected')
  return {
    ...source,
    piece: { ...detected, id: source.piece.id },
    cutout: detected.photo,
    crop: full ? undefined : { bounds, image },
  }
}
