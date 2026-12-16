export type PhotoQuality = 'dark' | 'blurry'

// These cutoffs are calibrated for an 8-bit, 192-pixel thumbnail. Compare
// second differences with the local gradient, so plain fabrics stay quiet.
export function qualityOfPixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): PhotoQuality | undefined {
  const values = new Uint8Array(width * height)
  for (let i = 0, pos = 0; i < values.length; i++, pos += 4) {
    if (data[pos + 3] < 255) return // transparent products and cutouts
    values[i] = Math.round(0.299 * data[pos] + 0.587 * data[pos + 1] + 0.114 * data[pos + 2])
  }

  const bins = new Uint32Array(256)
  const x0 = Math.round(width * 0.1)
  const y0 = Math.round(height * 0.1)
  let laplacian = 0,
    gradient = 0,
    count = 0
  for (let y = y0; y < height - y0; y++) {
    for (let x = x0; x < width - x0; x++) {
      const i = y * width + x
      const c = values[i]
      bins[c]++
      if (x === x0 || y === y0 || x === width - x0 - 1 || y === height - y0 - 1) continue
      const l = values[i - 1],
        r = values[i + 1],
        u = values[i - width],
        d = values[i + width]
      laplacian += (l + r + u + d - 4 * c) ** 2
      gradient += (r - l) ** 2 + (d - u) ** 2
      count++
    }
  }
  function percentile(q: number) {
    let n = Math.floor(q * (width - 2 * x0) * (height - 2 * y0))
    for (let v = 0; v < bins.length; v++) {
      n -= bins[v]
      if (n < 0) return v
    }
    return 255
  }
  if (percentile(0.5) < 38 && percentile(0.9) < 85) return 'dark'
  if (percentile(0.95) - percentile(0.05) > 45 && gradient > count * 9 && laplacian < gradient * 0.11)
    return 'blurry'
}

// Only use a local preview. Expo's native image APIs don't expose RGBA bytes,
// so quality hints are optional and never block recognition or saving.
export async function photoQuality(uri: string): Promise<PhotoQuality | undefined> {
  if (typeof document === 'undefined' || !uri.startsWith('data:image/')) return
  try {
    const image = new window.Image()
    image.src = uri
    await image.decode()
    const { naturalWidth: width, naturalHeight: height } = image
    const scale = 192 / Math.max(width, height)
    if (scale > 1 || Math.min(width, height) < 96) return
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    if (Math.min(canvas.width, canvas.height) < 40) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    return qualityOfPixels(
      ctx.getImageData(0, 0, canvas.width, canvas.height).data,
      canvas.width,
      canvas.height,
    )
  } catch {
    return
  }
}
