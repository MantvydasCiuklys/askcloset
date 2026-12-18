export function photoPath(id: string, size?: 'thumb') {
  // encodeURIComponent leaves "." and ".." alone, which URL parsers resolve
  // as path segments. A photo ID must never change the request destination.
  if (!id || id === '.' || id === '..' || /^data:/i.test(id)) throw new Error('Invalid photo ID.')
  return '/photos/' + encodeURIComponent(id) + (size === 'thumb' ? '?size=thumb' : '')
}

// Older servers always return a data URI. Older clients without the native
// blob reader can still request the same format from a newer server.
export function photoHeaders(size?: 'thumb') {
  const binary =
    typeof FileReader === 'function' &&
    typeof FileReader.prototype.readAsDataURL === 'function' &&
    typeof Response !== 'undefined' &&
    typeof Response.prototype.blob === 'function'
  if (!binary) return { Accept: 'text/plain' }
  const fallback = 'image/png, image/jpeg, text/plain;q=0.5'
  const thumb =
    size === 'thumb' && typeof Blob !== 'undefined' && typeof Blob.prototype.arrayBuffer === 'function'
  return { Accept: thumb ? 'image/webp, ' + fallback : fallback }
}

async function webpHeader(blob: Blob) {
  if (blob.size <= 20) return false
  // Only copy the RIFF header and first chunk descriptor, never the image.
  const head = new DataView(await blob.slice(0, 20).arrayBuffer())
  const chunk = head.getUint32(12)
  const length = head.getUint32(16, true)
  return (
    head.getUint32(0) === 0x52494646 && // RIFF
    head.getUint32(4, true) === blob.size - 8 &&
    head.getUint32(8) === 0x57454250 && // WEBP
    [0x56503820, 0x5650384c, 0x56503858].includes(chunk) && // VP8, VP8L or VP8X
    length > 0 &&
    length <= blob.size - 20
  )
}

export async function readPhoto(
  response: Response,
  signal: AbortSignal,
  size?: 'thumb',
): Promise<string> {
  const mime = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  if (mime !== 'image/png' && mime !== 'image/jpeg' && mime !== 'image/webp') {
    const src = await response.text()
    // The renderer must never receive a remote URL or active document.
    if (!/^data:image\/(?:png|jpeg);base64,./.test(src)) throw new Error('Invalid photo response.')
    return src
  }

  // Use the platform encoder directly. Avoid object URLs, intermediate JS
  // arrays and the per-byte string copies of a JavaScript base64 encoder.
  const blob: Blob & { close?: () => void } = await response.blob()
  let cancel: (() => void) | undefined
  try {
    if (!blob.size) throw new Error('Empty photo.')
    if (mime === 'image/webp' && (size !== 'thumb' || !(await webpHeader(blob))))
      throw new Error('Invalid photo response.')
    if (signal.aborted) throw new Error('Photo cancelled.')
    const src = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      const fail = () => reject(new Error('Could not read the photo.'))
      reader.onload = () => (typeof reader.result === 'string' ? resolve(reader.result) : fail())
      reader.onerror = reader.onabort = fail
      cancel = () => {
        // Some native readers do not dispatch an abort event.
        reject(new Error('Photo cancelled.'))
        reader.abort()
      }
      signal.addEventListener('abort', cancel)
      reader.readAsDataURL(blob)
    })
    const start = src.indexOf(',') + 1
    const signature = mime === 'image/png' ? 'iVBORw0KGg' : mime === 'image/webp' ? 'UklGR' : '/9j/'
    if (!start || !src.startsWith(signature, start)) throw new Error('Invalid photo response.')
    // Android may omit the MIME type on a network Blob. The response header
    // and image signature above determine the type passed to the renderer.
    const prefix = 'data:' + mime + ';base64,'
    return src.startsWith(prefix) ? src : prefix + src.slice(start)
  } finally {
    if (cancel) signal.removeEventListener('abort', cancel)
    blob.close?.()
  }
}
