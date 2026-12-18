import { eraseEdge } from './edgePatch'

export type Point = { x: number; y: number }
export type Tool = 'Erase' | 'Erase area' | 'Restore' | 'Move'

// The only permissible sources are local, metadata-free image previews.
async function pixels(uri: string) {
  if (!/^data:image\/(png|jpeg|webp);base64,/i.test(uri)) throw new Error('Invalid source')
  const image = new Image()
  image.src = uri
  await image.decode()
  const { naturalWidth: w, naturalHeight: h } = image
  if (!w || !h || w > 850 || h > 850) throw new Error('Invalid image size')
  const surface = document.createElement('canvas')
  surface.width = w
  surface.height = h
  const ctx = surface.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(image, 0, 0)
  return ctx.getImageData(0, 0, w, h)
}

export async function openMask(
  canvas: HTMLCanvasElement,
  cutout: string,
  restore: string | undefined,
  signal: AbortSignal,
) {
  const base = await pixels(cutout)
  const original = restore ? await pixels(restore) : base
  if (signal.aborted) throw new Error('Cancelled')
  const { width, height } = base
  if (original.width !== width || original.height !== height) throw new Error('Unaligned images')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  const picture = ctx.createImageData(width, height)
  const initial = new Uint8Array(width * height)
  for (let i = 0; i < initial.length; i++) initial[i] = base.data[4 * i + 3]

  // Save only opacity (one byte per pixel). Limit the combined history to
  // 12 MiB, even at full resolution. The initial state is always recoverable.
  const limit = Math.min(40, Math.floor((12 * 1024 * 1024) / initial.length))
  const past: Uint8Array[] = []
  const future: Uint8Array[] = []
  let alpha: Uint8Array = initial
  let before: Uint8Array | undefined

  function render(left = 0, top = 0, right = width, bottom = height) {
    const dest = picture.data
    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const i = y * width + x
        const k = i * 4
        // Pull restored colors only from the aligned crop. Never encode a
        // discarded background or leave hidden RGB behind an erased pixel.
        const source = alpha[i] > initial[i] ? original.data : base.data
        dest[k] = alpha[i] ? source[k] : 0
        dest[k + 1] = alpha[i] ? source[k + 1] : 0
        dest[k + 2] = alpha[i] ? source[k + 2] : 0
        dest[k + 3] = alpha[i]
      }
    }
    if (right > left && bottom > top)
      ctx.putImageData(picture, 0, 0, left, top, right - left, bottom - top)
  }
  render()

  function commit() {
    const snapshot = before
    if (snapshot && alpha.some((a, i) => a !== snapshot[i])) {
      past.push(snapshot)
      if (past.length > limit) past.shift()
      future.length = 0
    }
    before = undefined
  }
  function step(from: Uint8Array[], to: Uint8Array[]) {
    const target = from.pop()
    if (!target) return
    to.push(alpha)
    alpha = target
    render()
  }
  return {
    width,
    height,
    guide: restore ?? cutout,
    status() {
      return {
        undo: !!past.length,
        redo: !!future.length,
        changed: alpha.some((a, i) => a !== initial[i]),
        empty: !alpha.some((a) => a > 60),
      }
    },
    undo: () => step(past, future),
    redo: () => step(future, past),
    reset() {
      before = alpha
      alpha = initial
      commit()
      render()
    },
    commit,
    eraseArea({ x, y }: Point) {
      const next = eraseEdge({ rgba: picture.data, alpha, width, height }, x, y)
      if (!next) return false
      before = alpha
      alpha = next
      commit()
      render()
      return true
    },
    // Rasterize the whole segment, including the first tap. Interpolating
    // from the start of each stroke keeps its softness independent of speed.
    paint(a: Point, b: Point, radius: number, tool: 'Erase' | 'Restore') {
      if (!before) {
        before = alpha
        alpha = before.slice()
      }
      const dx = b.x - a.x,
        dy = b.y - a.y
      const length2 = dx * dx + dy * dy || 1
      const left = Math.max(0, Math.floor(Math.min(a.x, b.x) - radius - 1))
      const top = Math.max(0, Math.floor(Math.min(a.y, b.y) - radius - 1))
      const right = Math.min(width, Math.ceil(Math.max(a.x, b.x) + radius + 1))
      const bottom = Math.min(height, Math.ceil(Math.max(a.y, b.y) + radius + 1))
      for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
          const u = x + 0.5 - a.x,
            v = y + 0.5 - a.y
          const t = Math.max(0, Math.min(1, (u * dx + v * dy) / length2))
          const dist = Math.sqrt((u - t * dx) ** 2 + (v - t * dy) ** 2)
          const strength = Math.min(1, radius + 0.5 - dist)
          if (strength <= 0) continue
          const i = y * width + x
          const ceiling = Math.max(initial[i], original.data[i * 4 + 3])
          const target = tool === 'Erase' ? 0 : ceiling
          const value = Math.round(before[i] + strength * (target - before[i]))
          alpha[i] = tool === 'Erase' ? Math.min(value, alpha[i]) : Math.max(value, alpha[i])
        }
      }
      render(left, top, right, bottom)
    },
  }
}
