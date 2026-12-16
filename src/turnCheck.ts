import { inferTurnDirection } from './inferTurn'

// A conservative on-device check of the exact 17 JPEGs in review. Only
// warn about strong evidence. A symmetrical top can look similar on both
// sides, and a contrasting background may move with a handheld camera.
export type TurnWarning = 'still' | 'return' | 'twice' | 'end' | 'pause'

const size = 40

function normalize(grey: Float32Array) {
  let sum = 0
  let square = 0
  for (const v of grey) {
    sum += v
    square += v * v
  }
  const mean = sum / grey.length
  const contrast = Math.sqrt(Math.max(100, square / grey.length - mean * mean))
  return grey.map((v) => (v - mean) / contrast)
}

function distance(a: Float32Array, b: Float32Array) {
  let difference = 0
  for (let i = 0; i < a.length; i++) difference += Math.abs(a[i] - b[i])
  return difference / a.length
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  const i = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[i] : (sorted[i - 1] + sorted[i]) / 2
}

export function turnWarning(frames: Float32Array[]): TurnWarning | undefined {
  if (frames.length !== 17) return
  const normalized = frames.map(normalize)
  const steps = (images: Float32Array[]) => images.slice(1).map((frame, i) => distance(frame, images[i]))
  const changes = steps(frames)
  const motion = steps(normalized)
  const step = median(motion)
  const across = normalized.slice(1).map((view) => distance(view, normalized[0]))
  const span = median(across.slice(0, -1))
  if (
    (Math.max(...across) < 0.115 && median(changes) < 2) ||
    frames.every((frame) => distance(frame, frames[0]) < 1.3)
  )
    return 'still'

  // Compare entire sequences. Two similar endpoints alone are expected.
  const backward = normalized.slice(1, 8).map((view, i) => distance(view, normalized[15 - i]))
  if (median(backward) < Math.min(0.105 * span, 0.18 * step)) return 'return'
  const repeated = normalized.slice(0, 9).map((view, i) => distance(view, normalized[8 + i]))
  if (median(repeated) < Math.min(0.115 * span, 0.18 * step)) return 'twice'
  if (across[15] > Math.max(1.72 * span, 2.5 * step)) return 'end'

  // A single brief hold is recoverable. Require two abnormally quiet
  // intervals even after accounting for exposure changes.
  const stalled = (values: number[], fraction: number) => {
    const limit = fraction * median(values)
    return values.filter((v) => v < limit).length >= 2
  }
  if (stalled(changes, 0.16) && stalled(motion, 0.2)) return 'pause'
}

export async function checkTurn(frames: string[], signal: AbortSignal, suggest = false) {
  if (typeof document === 'undefined' || signal.aborted) return
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true })
  if (!ctx) return
  const pixels: Float32Array[] = []
  const direction: Float32Array[] = []
  const detail = suggest ? document.createElement('canvas') : undefined
  if (detail) detail.width = detail.height = 72
  const motion = detail?.getContext('2d', { alpha: false, willReadFrequently: true })
  if (motion) motion.imageSmoothingQuality = 'high'
  const image = document.createElement('img')
  if (!image.decode) return
  // Never hold a scan up for a decoder on a low-memory phone.
  const timeout = setTimeout(stop, 1500)
  let stopped = false
  function stop() {
    stopped = true
    image.removeAttribute('src')
  }
  signal.addEventListener('abort', stop, { once: true })
  try {
    ctx.imageSmoothingQuality = 'high'
    for (const uri of frames) {
      if (!uri.startsWith('data:image/jpeg;base64,')) return
      image.src = uri
      await image.decode()
      if (stopped) return
      ctx.drawImage(image, 0, 0, size, size)
      const data = ctx.getImageData(0, 0, size, size).data
      const values = new Float32Array(size * size)
      for (let i = 0; i < values.length; i++) {
        const p = 4 * i
        values[i] = Math.round(data[p] * 0.299 + data[p + 1] * 0.587 + data[p + 2] * 0.114)
      }
      pixels.push(values)
      if (motion) {
        motion.drawImage(image, 0, 0, 72, 72)
        const rgba = motion.getImageData(0, 0, 72, 72).data
        const gray = new Float32Array(72 * 72)
        for (let i = 0; i < gray.length; i++) {
          const p = 4 * i
          gray[i] = (rgba[p] + 2 * rgba[p + 1] + rgba[p + 2]) / 4
        }
        direction.push(gray)
      }
    }
    const warning = turnWarning(pixels)
    if (warning) return warning
    if (motion && inferTurnDirection(direction) === 'right') return 'right' as const
  } catch {
    // A thumbnail failure can safely fall back to the full server checks.
    return
  } finally {
    clearTimeout(timeout)
    signal.removeEventListener('abort', stop)
    stop()
    canvas.width = canvas.height = 0
    if (detail) detail.width = detail.height = 0
  }
}
