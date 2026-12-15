import { Platform } from 'react-native'
import * as Crypto from 'expo-crypto'
import * as ImagePicker from 'expo-image-picker'
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator'
import { api, requirePhotoAccount } from './service'
import type { BatchPhoto } from './capture'
import type { Bounds, Size } from './cropGeometry'
import type { Piece } from './stylist'

export type Region = {
  bounds: Bounds
  image?: string
  piece: (Omit<Piece, 'id'> & { photo: string }) | null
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
    base64: image.base64,
  }
}

export async function scanWardrobe(
  camera: boolean,
  start: () => void,
  mode: 'flat' | 'outfit' = 'flat',
  preview?: (uri: string, size: Size) => void,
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
    const { original, size, base64 } = await prepare(asset, mode === 'outfit').catch(() => {
      throw new Error('Couldn’t open this photo. Try a JPEG or PNG.')
    })
    preview?.(original, size)
    let regions: Region[]
    try {
      regions = await (await api('/scan', 'POST', { image: base64, mode })).json()
    } catch {
      throw new Error('Couldn’t scan this photo. Try again or add individual photos.')
    }
    // The full frame stays in review for recropping. Only the chosen piece
    // image goes through the normal batch save and upload.
    return regionCaptures(regions, original, size, mode === 'outfit')
  } finally {
    if (Platform.OS === 'web' && asset.uri.startsWith('blob:')) URL.revokeObjectURL(asset.uri)
  }
}

export function regionCaptures(
  regions: Region[],
  original: string,
  size: Size,
  cutoutOnly: boolean,
): BatchPhoto[] {
  return regions.flatMap(({ bounds, image, piece: detected }): BatchPhoto[] => {
    const id = Crypto.randomUUID()
    const cutout = detected?.photo ? 'data:image/png;base64,' + detected.photo : undefined
    // A worn garment has only the extracted pixels. Never use a rectangular
    // region of the person's original photo for the saved wardrobe image.
    const crop = cutoutOnly ? cutout : image
    if (!crop) return []
    const piece: Piece = detected
      ? { ...detected, id, photo: cutout }
      : { id, photo: crop, name: '', color: '', material: '', style: 'Casual', category: 'Tops' }
    return [
      {
        included: !!detected,
        capture: { original, size, crop: { bounds, image: crop }, piece, cutout, cutoutOnly },
      },
    ]
  })
}
