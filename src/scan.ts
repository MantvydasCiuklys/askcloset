import { Platform } from 'react-native'
import * as Crypto from 'expo-crypto'
import * as ImagePicker from 'expo-image-picker'
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator'
import { api, requirePhotoAccount, type Recognition, recognizedPhoto } from './service'
import type { BatchPhoto } from './capture'
import type { Bounds, Size } from './cropGeometry'
import type { Piece } from './stylist'

export type Region = {
  bounds: Bounds
  image?: string
  reviewCrop?: boolean
  isolation?: Bounds
  piece: Recognition | null
}

async function prepare(asset: ImagePicker.ImagePickerAsset, outfit: boolean) {
  const png = asset.mimeType === 'image/png' || asset.mimeType === 'image/webp'
  const { width, height } = asset
  if (Platform.OS === 'web' && (!width || !height)) throw new Error('Unreadable image')
  const resize = (limit: number) =>
    manipulateAsync(
      asset.uri,
      Math.max(width, height) > limit
        ? [{ resize: width > height ? { width: limit } : { height: limit } }]
        : [],
      { compress: 0.9, base64: true, format: png ? SaveFormat.PNG : SaveFormat.JPEG },
    )
  // Keep small items clear while leaving room for JSON under the API's 8 MiB limit.
  // Use the same input pixels in both shopping and wardrobe outfit scans.
  let image = await resize(outfit ? 1200 : 1800)
  if (image.base64 && image.base64.length > 8_000_000) image = await resize(1200)
  if (!image.base64 || image.base64.length > 8_000_000) throw new Error('Unreadable image')
  return {
    original: 'data:image/' + (png ? 'png' : 'jpeg') + ';base64,' + image.base64,
    size: { width: image.width, height: image.height },
  }
}

export async function scanWardrobe(
  camera: boolean,
  start: () => void,
  mode: 'flat' | 'outfit' = 'flat',
  preview?: (uri: string, size: Size) => void,
  active?: () => boolean,
): Promise<BatchPhoto[] | undefined> {
  if (!requirePhotoAccount()) return
  if (camera && Platform.OS !== 'web' && !(await ImagePicker.requestCameraPermissionsAsync()).granted)
    throw new Error('Allow camera access in settings or choose a photo instead.')
  const result = await (camera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync)({
    mediaTypes: ['images'],
    quality: 1,
    cameraType: ImagePicker.CameraType.back,
  })
  if (result.canceled) return
  const asset = result.assets[0]
  try {
    start()
    const { original, size } = await prepare(asset, mode === 'outfit').catch(() => {
      throw new Error('Couldn’t open this photo. Try a JPEG or PNG.')
    })
    if (active && !active()) return
    preview?.(original, size)
    return await scanPhoto(original, size, mode)
  } finally {
    if (Platform.OS === 'web' && asset.uri.startsWith('blob:')) URL.revokeObjectURL(asset.uri)
  }
}
export async function scanPhoto(original: string, size: Size, mode: 'flat' | 'outfit') {
  const regions: Region[] = await (
    await api('/scan', 'POST', { image: original.split(',')[1], mode })
  ).json()
  // The full frame stays in review for recropping. Only the chosen piece
  // image goes through the normal batch save and upload.
  return regionCaptures(regions, original, size, mode === 'outfit')
}

export function regionCaptures(
  regions: Region[],
  original: string,
  size: Size,
  cutoutOnly: boolean,
): BatchPhoto[] {
  return regions.flatMap(({ bounds, image, isolation, reviewCrop, piece: detected }): BatchPhoto[] => {
    const result = detected?.photo ? recognizedPhoto(detected) : undefined
    const cutout = result?.cutout
    // A worn garment has only the extracted pixels. Never use a rectangular
    // region of the person's original photo for the saved wardrobe image.
    const crop = cutoutOnly ? cutout : image
    if (!crop) return []
    const piece: Piece = result?.piece ?? {
      id: Crypto.randomUUID(),
      photo: crop,
      name: '',
      color: '',
      material: '',
      style: 'Casual',
      category: 'Tops',
    }
    return [
      {
        included: !!detected && !reviewCrop,
        capture: {
          original,
          size,
          crop: { bounds, image: crop },
          piece,
          cutout,
          cutoutOnly,
          reviewCrop,
          suggestions: result?.suggestions,
          upright: result?.upright,
          isolation: cutoutOnly ? undefined : isolation,
        },
      },
    ]
  })
}
