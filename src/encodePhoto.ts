import { ImageManipulator, SaveFormat, type ImageRef } from 'expo-image-manipulator'
import { photoDimensions, type PhotoEdit, type EncodedPhoto } from './photoEncoding'
import { releasePhoto } from './photoFiles'

export async function encodePhoto(uri: string, edit: PhotoEdit): Promise<EncodedPhoto> {
  const context = ImageManipulator.manipulate(uri)
  let image: ImageRef | undefined
  try {
    if (edit.crop) context.crop(edit.crop)
    if (edit.turns) context.rotate(edit.turns * 90)
    // The picker may report zero or stale dimensions. Measure the decoded
    // pixels and resize on the same context before writing any file.
    image = await context.renderAsync()
    const target = photoDimensions(image, edit.limit)
    if (image.width !== target.width || image.height !== target.height) {
      context.resize(target)
      image.release()
      image = undefined
      image = await context.renderAsync()
    }
    if (image.width !== target.width || image.height !== target.height)
      throw new Error('Unreadable image')
    const result = await image.saveAsync({
      base64: true,
      compress: edit.jpeg ? 0.9 : 1,
      format: edit.jpeg ? SaveFormat.JPEG : SaveFormat.PNG,
    })
    releasePhoto(result.uri, 'ImageManipulator')
    if (!result.base64 || !result.width || !result.height) throw new Error('Unreadable image')
    return {
      uri: 'data:image/' + (edit.jpeg ? 'jpeg' : 'png') + ';base64,' + result.base64,
      width: result.width,
      height: result.height,
    }
  } finally {
    image?.release()
    context.release()
  }
}
