import { references } from './references.ts'
import { isPersonal, type Piece } from './stylist.ts'

// A hand-picked illustration describes a type. It says nothing about the
// actual weave, print or cut of the garment in this person's wardrobe.
export function features(piece: Piece) {
  if (piece.template && !piece.photo) return
  const vector = piece.visual ?? (isPersonal(piece) ? undefined : references[piece.id])
  if (!vector?.length) return
  // Outfit search checks hundreds of legacy 512-value vectors. Validate each
  // in one pass, including missing entries in sparse arrays.
  let nonzero = false
  for (let i = 0; i < vector.length; i++) {
    const value = vector[i]
    if (!Number.isFinite(value)) return
    if (value !== 0) nonzero = true
  }
  return nonzero ? vector : undefined
}

function cosine(a: ArrayLike<number>, b: ArrayLike<number>) {
  let xy = 0,
    xx = 0,
    yy = 0
  for (let i = 0; i < a.length; i++) {
    xy += a[i] * b[i]
    xx += a[i] * a[i]
    yy += b[i] * b[i]
  }
  const score = xy / (Math.sqrt(xx * yy) || 1)
  return Number.isFinite(score) ? Math.min(1, Math.max(-1, score)) : 0
}

type Profile = { code: string; back: boolean; shape: Int8Array; palette: Uint8Array }
const profiles = new WeakMap<
  Piece,
  {
    primary?: string
    front?: string
    back?: string
    views: Profile[]
  }
>()

// Each version refers to one specific projection. Two unknown or incompatible
// profiles always fall back to the original image vectors.
function decode(code: string | undefined, back: boolean): Profile | undefined {
  if (typeof code !== 'string' || code.length !== 187 || !code.startsWith('v1.')) return
  try {
    const bytes = atob(code.slice(3))
    if (bytes.length !== 137) return
    const data = Uint8Array.from(bytes, (v) => v.charCodeAt(0))
    const shape = new Int8Array(data.buffer, 0, 128)
    if (!shape.some(Boolean)) return
    return { code, back, shape, palette: data.subarray(128) }
  } catch {
    return
  }
}

function viewsOf(piece: Piece) {
  if (piece.template && !piece.photo) return []
  const primary = piece.appearance
  const { front, back } = piece.scanAppearance ?? {}
  const cached = profiles.get(piece)
  if (cached && cached.primary === primary && cached.front === front && cached.back === back)
    return cached.views
  const views: Profile[] = []
  for (const code of new Set([primary, front, back])) {
    const view = decode(code, code === back && code !== primary && code !== front)
    if (view) views.push(view)
  }
  profiles.set(piece, { primary, front, back, views })
  return views
}

// Only compare explicitly named prints. A "shirt" has no known pattern.
const patterns = [
  ['plain', /\b(solid|plain|unpatterned)\b/i],
  ['stripes', /\b((?:pin)?stripe[ds]?|breton)\b/i],
  ['floral', /\b(floral|flowered)\b/i],
  ['dots', /\b(polka[ ‐‑–—-]dots?|dotted)\b/i],
  ['animal', /\b(animal[ ‐‑–—-]print|leopard|zebra|snake(?:skin)?)\b/i],
  ['checks', /\b(plaid|gingham|checked|tartan|checkered)\b/i],
] as const
export function namedPattern(piece: Piece) {
  return patterns.find(([, match]) => match.test(piece.name))?.[0]
}

// Use the current cutout's median RGB only. A separate scan angle can show
// another color, and the channel medians of a print can invent a shade.
export function photoShade(piece: Piece): [number, number, number] | undefined {
  if (!piece.photo || !piece.appearance) return
  const pattern = namedPattern(piece)
  if (pattern && pattern !== 'plain') return
  const tones = viewsOf(piece).find((view) => view.code === piece.appearance)?.palette
  if (!tones) return
  // Skip high-contrast photos even when the pattern has no name.
  for (let i = 0; i < 3; i++) {
    if (tones[i + 6] - tones[i] > 110 || tones[i] > tones[i + 3] || tones[i + 3] > tones[i + 6]) return
  }
  return [tones[3], tones[4], tones[5]]
}

// Describe what the photos show, not a dye difference. Lighting and exposure
// can change the apparent shade even when both labels have the same color.
export function shadeShift(candidate: Piece, piece: Piece) {
  const a = photoShade(candidate)
  const b = photoShade(piece)
  if (!a || !b) return
  const changes = a.map((channel, i) => channel - b[i])
  const low = Math.min(...changes),
    high = Math.max(...changes)
  if (Math.max(-low, high) < 32) return
  return low >= -8 ? 'lighter' : high <= 8 ? 'darker' : 'different'
}

// Compare shadow, midtone and highlight RGB. A change in hue or print
// contrast carries more weight than a shift in exposure across the frame.
function paletteMatch(a: Uint8Array, b: Uint8Array) {
  let value = 0,
    chroma = 0,
    contrast = 0
  for (let i = 0; i < 9; i += 3) {
    const r = a[i] - b[i],
      g = a[i + 1] - b[i + 1],
      blue = a[i + 2] - b[i + 2]
    const avg = (r + g + blue) / 3
    value += Math.abs(avg)
    chroma += Math.hypot(r - avg, g - avg, blue - avg)
  }
  for (let i = 0; i < 3; i++) contrast += (a[i + 6] - a[i] - (b[i + 6] - b[i])) ** 2
  return Math.max(0, 1 - ((chroma + 0.4 * value) / 3 + 0.12 * Math.sqrt(contrast / 3)) / 255)
}

export function visualMatch(a: Piece, b: Piece) {
  if (a.photo && a.photo === b.photo) return { similarity: 1, detailed: false }
  const left = viewsOf(a),
    right = viewsOf(b)
  if (!left.length || !right.length) {
    const x = features(a),
      y = features(b)
    return { similarity: x && x.length === y?.length ? cosine(x, y) : 0, detailed: false }
  }
  let raw = -Infinity,
    back = false
  for (const one of left) {
    for (const other of right) {
      const shape = cosine(one.shape, other.shape)
      const color = paletteMatch(one.palette, other.palette)
      const score = 0.65 * shape + 0.35 * color
      if (score > raw) {
        raw = score
        back = one.back || other.back
      }
    }
  }
  // Map the new scale onto the similarity thresholds used by shopping and
  // outfit variety. This is a relative ordering, not a confidence percentage.
  const similarity = raw >= 0.95 ? 0.98 + (raw - 0.95) * 0.4 : Math.max(0, 0.505 + 0.5 * raw)
  return { similarity: Math.min(1, similarity), detailed: true, back }
}
