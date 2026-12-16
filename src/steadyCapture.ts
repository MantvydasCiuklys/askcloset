import {
  type WardrobeFrame,
  describeWardrobeFrame,
  wardrobeDistance,
  wardrobeGridSide as side,
} from './wardrobeFrames.ts'

export type SteadyResult = {
  status: 'aim' | 'steady' | 'hold' | 'next' | 'dark' | 'capture'
  progress: number
}

const holdSeconds = 0.75

// Detect stripes and seams inside the garment that disappear when averaging
// colors into tiles. Adjust the edge threshold for changes in room brightness.
function texture({ width, height, pixels }: WardrobeFrame, light: number) {
  const edge = Math.max(10, light * 0.08)
  const x0 = Math.floor(width / 4)
  const y0 = Math.floor(height / 4)
  const luma = (p: number) => (pixels[p] + 2 * pixels[p + 1] + pixels[p + 2]) / 4
  let horizontal = 0
  let vertical = 0
  for (let y = y0; y < height - y0; y++) {
    for (let x = x0; x < width - x0; x++) {
      const i = (y * width + x) * 4
      const value = luma(i)
      if (Math.abs(value - luma(i + 4)) > edge) horizontal++
      if (Math.abs(value - luma(i + width * 4)) > edge) vertical++
    }
  }
  const area = (width - 2 * x0) * (height - 2 * y0)
  return { horizontal: horizontal / area, vertical: vertical / area }
}

function fingerprint(frame: WardrobeFrame) {
  const { width, height, pixels } = frame
  if (!Number.isInteger(width) || !Number.isInteger(height)) return
  if (width < side || height < side || pixels.length !== width * height * 4) return
  const view = describeWardrobeFrame(frame)
  const { rgb, contrast } = view

  // Estimate the garment's proportions from the spread around its own center.
  // This separates similar colors in different cuts even as the phone moves.
  let weight = 0
  let sx = 0
  let sy = 0
  let xx = 0
  let yy = 0
  let edges = 0
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const i = (y * side + x) * 3
      const foreground = Math.hypot(rgb[i], rgb[i + 1], rgb[i + 2])
      const w = Math.max(0, foreground - 0.8 * contrast) ** 2
      weight += w
      sx += w * x
      sy += w * y
      xx += w * x * x
      yy += w * y * y
      if (x === 0 || y === 0 || x === side - 1 || y === side - 1) continue
      for (let c = i; c < i + 3; c++) {
        edges += (rgb[c] - rgb[c + 3]) ** 2 + (rgb[c] - rgb[c + 3 * side]) ** 2
      }
    }
  }
  const aspect = 0.5 * Math.log((1 + xx * weight - sx * sx) / (1 + yy * weight - sy * sy))
  const detail = Math.sqrt(edges / (3 * (side - 2) ** 2)) / Math.max(13, contrast)
  return { ...view, detail, aspect, ...texture(frame, view.light) }
}

type View = NonNullable<ReturnType<typeof fingerprint>>

// A tiny shift moves more edges on a busy garment than on a plain one.
function movement(a: View, b: View, shift = 0) {
  return wardrobeDistance(a, b, shift) / Math.max(1, (a.detail + b.detail) / 2)
}

function textureChange(a: View, b: View) {
  return Math.hypot(a.horizontal - b.horizontal, a.vertical - b.vertical)
}

function repeated(a: View, b: View) {
  const [red, green, blue] = a.color.map((value, i) => value - b.color[i])
  if (Math.hypot(red - green, blue - green) > 12) return false
  const density = Math.max(a.horizontal + a.vertical, b.horizontal + b.vertical)
  if (textureChange(a, b) > Math.min(0.18, 0.025 + 0.25 * density)) return false
  const change = movement(a, b, 1)
  // On very pale backgrounds the outline is too uncertain to rely on alone.
  const differentCut = Math.min(a.contrast, b.contrast) > 9 && Math.abs(a.aspect - b.aspect) > 0.31
  return change < (differentCut ? 0.43 : 0.64)
}

/** Live suggestions only. Keep compact descriptors, never the camera frames. */
export function createSteadyCapture() {
  const accepted: (View | undefined)[] = []
  let hold: { start: View; previous: View; time: number; elapsed: number; path: number } | undefined

  function resetMotion() {
    hold = undefined
  }

  function pause(status: SteadyResult['status']): SteadyResult {
    resetMotion()
    return { status, progress: 0 }
  }

  function update(frame: WardrobeFrame): SteadyResult {
    const view = fingerprint(frame)
    const { time } = frame
    if (!view || !Number.isFinite(time)) return pause('aim')
    if (view.light < 36 && view.contrast < 50) return pause('dark')
    if (view.contrast < 4 || view.framing < 0.52) return pause('aim')
    // Strong patterns can look sharp even through blur.
    if (view.focus < 0.18 + 0.64 * Math.min(0.65, view.horizontal + view.vertical))
      return pause('steady')
    if (accepted.some((saved) => saved && repeated(view, saved))) return pause('next')

    if (!hold || time <= hold.time || time - hold.time > 0.65) {
      hold = { start: view, previous: view, time, elapsed: 0, path: 0 }
      return { status: 'hold', progress: 0 }
    }

    // Allow a slow phone at least three samples. A long pause or a clock
    // jump starts a fresh hold instead of taking a surprise photo.
    hold.elapsed += Math.min(0.4, time - hold.time)
    const step = movement(hold.previous, view)
    const drift = movement(hold.start, view)
    hold.path += step
    // A slow pan moves consistently in one direction. Hand jitter often
    // traces a longer path while staying close to the starting view.
    const pan = hold.elapsed >= holdSeconds && drift > 0.32 && drift > 0.72 * hold.path
    const tolerance = Math.max(0.26, Math.min(0.58, view.contrast / 22))
    if (step > 0.48 || drift > tolerance || pan || textureChange(hold.start, view) > 0.2) {
      hold = { start: view, previous: view, time, elapsed: 0, path: 0 }
      return { status: 'steady', progress: 0 }
    }
    hold.previous = view
    hold.time = time
    if (hold.elapsed >= holdSeconds) return { status: 'capture', progress: 1 }
    return { status: 'hold', progress: hold.elapsed / holdSeconds }
  }

  // Keep manual captures in the same order so undo removes exactly one.
  function accept(frame: WardrobeFrame) {
    accepted.push(fingerprint(frame))
    resetMotion()
  }

  function undo() {
    accepted.pop()
    resetMotion()
  }

  return { update, accept, undo, resetMotion }
}
