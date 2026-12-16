/** Opaque RGBA thumbnail sampled at `time` seconds into the clip. */
export type WardrobeFrame = {
  time: number
  width: number
  height: number
  pixels: Uint8ClampedArray
}

const side = 12
const clamp = (value: number) => Math.max(0, Math.min(1, value))

function describe({ width, height, pixels }: WardrobeFrame) {
  // Tile means keep small movements and fine fabric patterns from looking like scene cuts.
  const rgb = new Float32Array(side * side * 3)
  const counts = new Uint16Array(side * side)
  const luma = new Uint8Array(width * height)
  for (let y = 0; y < height; y++) {
    const row = Math.floor((y * side) / height) * side
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const r = pixels[4 * i]
      const g = pixels[4 * i + 1]
      const b = pixels[4 * i + 2]
      luma[i] = (r + 2 * g + b) / 4
      const cell = row + Math.floor((x * side) / width)
      counts[cell]++
      rgb[3 * cell] += r
      rgb[3 * cell + 1] += g
      rgb[3 * cell + 2] += b
    }
  }

  // Compare edge sharpness with edge energy, so a patterned shirt doesn't
  // systematically outrank a plain one. Ignore weak sensor noise.
  let edges = 0
  let sharp = 0
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x
      const l = luma[i - 1]
      const r = luma[i + 1]
      const u = luma[i - width]
      const d = luma[i + width]
      const gradient = (l - r) ** 2 + (u - d) ** 2
      if (gradient < 100) continue
      edges += gradient
      sharp += (l + r + u + d - 4 * luma[i]) ** 2
    }
  }

  // Estimate the backdrop from the top and bottom strips. Relative colors
  // change less when the camera adjusts white balance or exposure.
  const background = [0, 0, 0]
  const means = [0, 0, 0]
  for (let i = 0; i < rgb.length; i++) {
    rgb[i] /= counts[Math.floor(i / 3)]
    means[i % 3] += rgb[i] / counts.length
    if (i < side * 3 || i >= rgb.length - side * 3) background[i % 3] += rgb[i] / (side * 2)
  }
  const gain = 180 / Math.max(80, (background[0] + background[1] + background[2]) / 3)

  // Weight cells that stand out from the backdrop when estimating how well
  // the garment is centered and which colors belong to it.
  const color = [0, 0, 0]
  let contrast = 0
  let centered = 0
  let total = 0
  for (let cell = 0; cell < counts.length; cell++) {
    const x = cell % side
    const y = Math.floor(cell / side)
    let difference = 0
    for (let c = 0; c < 3; c++) {
      const value = rgb[3 * cell + c]
      contrast += (value - means[c]) ** 2
      difference += (value - background[c]) ** 2
      rgb[3 * cell + c] = (value - background[c]) * gain
    }
    const weight = Math.max(0, Math.sqrt(difference) - 8)
    const radius = ((x + 0.5) / side - 0.5) ** 2 + ((y + 0.5) / side - 0.5) ** 2
    for (let c = 0; c < 3; c++) color[c] += weight * rgb[3 * cell + c]
    centered += weight * clamp(1 - radius * 3)
    total += weight
  }
  const focus = clamp((sharp / Math.max(1, edges) - 0.08) / 0.54)
  const framing = centered / Math.max(1, total)
  return {
    rgb,
    color: color.map((c) => c / Math.max(1, total)),
    contrast: Math.sqrt(contrast / rgb.length) * gain,
    light: (means[0] + 2 * means[1] + means[2]) / 4,
    focus,
    framing,
  }
}

type View = ReturnType<typeof describe>

// Compare the central grid in units of scene contrast, so a white shirt
// against a light wall can register as much movement as a dark coat.
function distance(a: View, b: View, shift = 0) {
  let best = Infinity
  for (let y = -shift; y <= shift; y++) {
    for (let x = -shift; x <= shift; x++) {
      const offset = 3 * (x + y * side)
      let delta = 0
      for (let row = 1; row < side - 1; row++) {
        const from = (row * side + 1) * 3
        const end = from + (side - 2) * 3
        for (let i = from; i < end; i++) {
          const diff = a.rgb[i] - b.rgb[i + offset]
          delta += diff * diff
        }
      }
      best = Math.min(delta, best)
    }
  }
  return Math.sqrt(best / (3 * (side - 2) ** 2)) / Math.max(13, (a.contrast + b.contrast) / 2)
}

function matches(a: View, b: View) {
  // Allow a one-cell camera shift for duplicates. Require a closer shape
  // match if the foreground hue or contrast changed appreciably.
  const [red, green, blue] = a.color.map((value, i) => value - b.color[i])
  const tint = Math.hypot(red - green, blue - green)
  const contrastRatio = Math.min(a.contrast, b.contrast) / Math.max(a.contrast, b.contrast)
  const threshold = tint > 12 ? 0.28 : contrastRatio < 0.88 ? 0.43 : 0.7
  return distance(a, b, 1) < threshold
}

export { describe as describeWardrobeFrame, distance as wardrobeDistance, side as wardrobeGridSide }

/** Pick chronological indices from ordered thumbnails sampled at about 4 fps. */
export function chooseWardrobeFrames(frames: WardrobeFrame[], limit = 8): number[] {
  const count = Math.floor(limit)
  if (!frames.length || !(count > 0)) return []
  const views: (View & { index: number; time: number })[] = []
  for (const [index, frame] of frames.entries()) {
    const { width, height, pixels, time } = frame
    if (!Number.isFinite(time) || !Number.isInteger(width) || !Number.isInteger(height)) continue
    if (width < side || height < side || pixels.length !== width * height * 4) continue
    views.push({ index, time, ...describe(frame) })
  }
  if (!views.length) return []

  // A continuous pass along a rail has few steady pairs. Find peaks in
  // centering there. In clips with pauses, favor the clearest stable holds.
  const motion = views.map((view, i) => (i ? distance(view, views[i - 1]) : Infinity))
  const sweeping = motion.filter((d) => d < 0.2).length < views.length * 0.18
  const ranked = []
  let group = 0
  for (const [i, view] of views.entries()) {
    const { contrast, focus, framing, light } = view
    const before = motion[i]
    const after = motion[i + 1] ?? Infinity
    const nearest = Math.min(before, after)
    // Require more movement to start a new hold than to disqualify a shaky frame.
    if (before > 0.36) group++
    if (contrast < 4 || focus < 0.04) continue

    const stability = clamp(1 - nearest / 0.55) + 0.5 * clamp(1 - Math.max(before, after) / 0.55)
    const exposurePenalty = clamp((light - 204) / 36) + clamp((48 - light) / 32)
    const score = sweeping
      ? framing + 0.06 * focus - 0.04 * exposurePenalty
      : focus * 0.6 + framing * 1.4 + stability * 0.65 - 0.42 * exposurePenalty
    ranked.push({ view, group, nearest, score })
  }
  ranked.sort((a, b) => b.score - a.score)

  // Consider just the best moment in each hold, then remove repeated
  // garments even if another item appeared in between.
  const chosen: typeof views = []
  const seen = new Set<number>()
  const separation = sweeping ? 1.65 : 0.55
  for (const { view, group, nearest, score } of ranked) {
    if (sweeping) {
      const betterNearby = ranked.some(
        (other) => other.score > score && Math.abs(other.view.time - view.time) < 1.1,
      )
      if (view.framing < 0.48 || betterNearby) continue
    } else {
      if (nearest > 0.3 || seen.has(group)) continue
      seen.add(group)
    }
    const repeated = chosen.some(
      (other) => Math.abs(view.time - other.time) < separation || matches(view, other),
    )
    if (repeated) continue
    chosen.push(view)
    if (chosen.length >= count) break
  }
  // A short clip may have a single usable frame. Blank clips stay empty.
  if (!chosen.length && ranked.length) chosen.push(ranked[0].view)
  return chosen.map((view) => view.index).sort((a, b) => a - b)
}
