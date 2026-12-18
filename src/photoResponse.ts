// Older servers always return a data URI. Older clients without the native
// blob reader can still request the same format from a newer server.
export function photoHeaders() {
  const binary =
    typeof FileReader === 'function' &&
    typeof FileReader.prototype.readAsDataURL === 'function' &&
    typeof Response !== 'undefined' &&
    typeof Response.prototype.blob === 'function'
  return { Accept: binary ? 'image/png, image/jpeg, text/plain;q=0.5' : 'text/plain' }
}

export async function readPhoto(response: Response, signal: AbortSignal): Promise<string> {
  const mime = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  if (mime !== 'image/png' && mime !== 'image/jpeg') {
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
    if (signal.aborted) throw new Error('Photo cancelled.')
    if (!blob.size) throw new Error('Empty photo.')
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
    const signature = mime === 'image/png' ? 'iVBORw0KGg' : '/9j/'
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
