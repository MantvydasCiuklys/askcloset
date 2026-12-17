import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import type { Size } from './cropGeometry'
import { photoDimensions, type PhotoEdit, type EncodedPhoto } from './photoEncoding'

export async function encodePhoto(uri: string, edit: PhotoEdit, original?: Size): Promise<EncodedPhoto> {
  const context = ImageManipulator.manipulate(uri)
  try {
    if (edit.crop) context.crop(edit.crop)
    const source = edit.crop ?? original
    if (source && edit.limit && Math.max(source.width, source.height) > edit.limit) {
      context.resize(photoDimensions(source, edit.limit))
    }
    if (edit.turns) context.rotate(edit.turns * 90)
    const image = await context.renderAsync()
    try {
      const result = await image.saveAsync({
        base64: true,
        compress: edit.jpeg ? 0.9 : 1,
        format: edit.jpeg ? SaveFormat.JPEG : SaveFormat.PNG,
      })
      if (!result.base64 || !result.width || !result.height) throw new Error('Unreadable image')
      return {
        uri: 'data:image/' + (edit.jpeg ? 'jpeg' : 'png') + ';base64,' + result.base64,
        width: result.width,
        height: result.height,
      }
    } finally {
      image.release()
    }
  } finally {
    context.release()
  }
}
