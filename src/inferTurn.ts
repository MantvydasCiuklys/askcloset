// Input is the 17 ordered 72px grayscale views in review. An interior
// detail on the visible face travels left when the camera walks right.
const side = 72
const bands = 12

// Use the middle 92% of the foreground mass to ignore isolated specks.
function extent(counts: Uint8Array) {
  const mass = counts.reduce((sum, n) => sum + n, 0)
  const trim = mass * 0.04
  let lo = 0,
    hi = side - 1
  for (let n = trim; n > counts[lo]; lo++) n -= counts[lo]
  for (let n = trim; n > counts[hi]; hi--) n -= counts[hi]
  return { center: (lo + hi) / 2, span: hi - lo + 1, mass }
}

function signature(gray: Float32Array) {
  if (gray.length !== side * side) return
  // Sample the top and bottom of the central region, away from racks.
  const rim = new Float32Array(440)
  let count = 0
  for (let y = 0; y < 5; y++)
    for (let x = 14; x < 58; x++) {
      rim[count++] = gray[y * side + x]
      rim[count++] = gray[(71 - y) * side + x]
    }
  const background = rim.sort()[220]
  const noise = rim.map((v) => Math.abs(v - background)).sort()[220]
  if (noise > 11) return
  // Robust contrast without sorting 5,184 pixels on the UI thread.
  const diff = new Float32Array(gray.length)
  const histogram = new Uint16Array(256)
  for (let i = 0; i < gray.length; i++) {
    diff[i] = Math.abs(gray[i] - background)
    histogram[Math.round(diff[i])]++
  }
  let contrast = 255
  let remaining = Math.ceil(diff.length * 0.03)
  while (contrast > 0 && remaining > histogram[contrast]) remaining -= histogram[contrast--]
  if (contrast < 28) return
  const threshold = Math.max(14, 4 * noise, 0.23 * contrast)
  const rows = new Uint8Array(side)
  const cols = new Uint8Array(side)
  for (let y = 0; y < side; y++)
    for (let x = 14; x < 58; x++)
      if (diff[y * side + x] > threshold) {
        rows[y]++
        cols[x]++
      }

  // Pool signed horizontal gradients into bands. Exclude the silhouette:
  // both outer edges can move in opposite directions on a single turn.
  const horizontal = extent(cols),
    vertical = extent(rows)
  const dx = 35.5 - horizontal.center
  const dy = 36 - vertical.center
  const values = new Float32Array(side * bands)
  let detail = 0
  for (let y = 0; y < side; y++) {
    const band = Math.floor((y + dy) / 6)
    if (band < 0 || band >= bands) continue
    let run = 0
    for (let x = 14; x < 58; x++) {
      const i = y * side + x
      run = diff[i] > threshold ? run + 1 : 0
      if (run < 5) continue
      const gradient = gray[i - 1] - gray[i - 3]
      if (Math.abs(gradient) < 3) continue
      if (Math.abs(gradient) > 7) detail++
      const interior = run > 5 && x < 57 && diff[i + 1] > threshold
      const edge = Math.sign(gradient) * Math.min(30, Math.abs(gradient) - 3) * (interior ? 1 : 0.4)
      const pos = x - 2 + dx
      const col = Math.floor(pos)
      if (col < 0 || col >= side - 1) continue
      const offset = band * side + col
      values[offset] += edge * (1 - (pos - col))
      values[offset + 1] += edge * (pos - col)
    }
  }
  let energy = 0
  for (const value of values) energy += value * value
  const norm = Math.sqrt(energy)
  // Outer span and average filled width, normalized for zoom.
  const width = (horizontal.span + horizontal.mass / vertical.span) / vertical.span
  if (norm > 0) for (let i = 0; i < values.length; i++) values[i] /= norm
  return { width, edges: detail >= 24 && norm > 0 ? values : undefined }
}

// The dot product of the two unit vectors is a normalized correlation.
// A positive offset means the detail moved to the left in the second frame.
function match(a?: Float32Array, b?: Float32Array) {
  if (!a || !b) return { similarity: 0, shift: 0, vote: 0 }
  let left = 0,
    right = 0,
    still = 0,
    shift = 0
  for (let dx = -12; dx <= 12; dx++) {
    let score = 0
    for (let row = 0; row < a.length; row += side) {
      const end = row + side + Math.min(0, dx)
      for (let i = row + Math.max(0, dx); i < end; i++) score += a[i] * b[i - dx]
    }
    if (dx && score > Math.max(left, right)) shift = dx
    if (dx > 0) left = Math.max(left, score)
    else if (dx < 0) right = Math.max(right, score)
    else still = score
  }
  // Near-perfect translations often come from camera pans.
  const best = Math.max(left, right)
  const clear = best >= 0.2 && best < 0.92 && best >= still + 0.025 && Math.abs(left - right) >= 0.08
  return { similarity: Math.max(best, still), shift, vote: clear ? left - right : 0 }
}

/** Advisory only. Run on the 17 original views, before any reversal. */
export function inferTurnDirection(frames: Float32Array[]): 'left' | 'right' | undefined {
  if (frames.length !== 17) return
  const samples = frames.map(signature)
  // A turn usually narrows twice, once at each side. Reject nearly
  // unchanged outlines and jumps well beyond four typical width changes.
  const widths = samples.map((s) => s?.width ?? 0)
  const path = widths.slice(1).reduce((d, w, i) => d + Math.abs(w - widths[i]), 0)
  widths.sort((a, b) => a - b)
  if (!widths[0] || widths[15] < 1.15 * widths[1] || path > 6 * (widths[16] - widths[0])) return

  const views = samples.map((s) => s?.edges)
  const closure = match(views[0], views[16]).similarity
  if (closure < 0.45) return
  const steps = views.slice(1).map((b, i) => match(views[i], b))
  const sum = steps.reduce((a, step) => a + step.vote, 0)
  const mass = steps.reduce((a, step) => a + Math.abs(step.vote), 0)
  if (Math.abs(sum) < 1.1) return

  // Require evidence across the turn, including several shifts too large
  // to attribute to a little handheld sway.
  const agrees = (step: ReturnType<typeof match>) => step.vote * sum > 0
  const support = steps.filter(agrees)
  // Lossy video can flip one or two of the small shifts. Require more
  // agreeing steps and a close return to the front to allow that noise.
  const agreement = closure > 0.85 && support.length >= 10 ? 2 / 3 : 0.75
  if (Math.abs(sum) < agreement * mass) return
  if (support.length < 8 || support.filter((step) => Math.abs(step.shift) >= 3).length < 3) return
  if (steps.filter((step) => step.vote * sum < 0).length > 2) return
  if (steps.slice(0, 8).filter(agrees).length < 2 || steps.slice(8).filter(agrees).length < 2) return
  return sum > 0 ? 'left' : 'right'
}
