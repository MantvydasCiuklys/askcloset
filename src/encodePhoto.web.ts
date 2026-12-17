import { photoDimensions, type PhotoEdit, type EncodedPhoto } from './photoEncoding'

// Draw directly into a bounded canvas. A large phone photo shouldn't require
// two full-resolution backing stores, a JS pixel loop or temporary blob URLs.
// Like the native path this encodes fresh pixels without the original EXIF.
export async function encodePhoto(uri: string, edit: PhotoEdit): Promise<EncodedPhoto> {
  const image = new Image()
  const canvas = document.createElement('canvas')
  try {
    image.src = uri
    await image.decode()
    const source = edit.crop ?? {
      originX: 0,
      originY: 0,
      width: image.naturalWidth,
      height: image.naturalHeight,
    }
    const { width, height } = photoDimensions(source, edit.limit)
    const turns = (((edit.turns ?? 0) % 4) + 4) % 4
    canvas.width = turns % 2 ? height : width
    canvas.height = turns % 2 ? width : height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Photo canvas unavailable')
    ctx.imageSmoothingQuality = 'high'
    // Integer transforms keep odd-sized masks aligned with their background.
    if (turns === 1) ctx.setTransform(0, 1, -1, 0, height, 0)
    if (turns === 2) ctx.setTransform(-1, 0, 0, -1, width, height)
    if (turns === 3) ctx.setTransform(0, -1, 1, 0, 0, width)
    ctx.drawImage(
      image,
      source.originX,
      source.originY,
      source.width,
      source.height,
      0,
      0,
      width,
      height,
    )
    const type = edit.jpeg ? 'image/jpeg' : 'image/png'
    const result = await new Promise<string>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) return reject(new Error('Could not encode photo'))
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result as string)
          reader.onerror = reader.onabort = () => reject(new Error('Could not read photo'))
          reader.readAsDataURL(blob)
        },
        type,
        0.9,
      )
    })
    return { uri: result, width: canvas.width, height: canvas.height }
  } finally {
    image.removeAttribute('src')
    canvas.width = canvas.height = 0
  }
}
