// Estimate how far a single garment turns between two small video frames.
// All calculations run on the user's device and use only luminance.
import { turnWeights } from './turnWeights.ts'

export const sampleSide = 72
const side = sampleSide / 2
const bounded = (value: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, value))
const deviation = (sum: number, squares: number, n: number) =>
  Math.sqrt(Math.max(0, squares / n - (sum / n) ** 2))
const edge = (value: number) => bounded(Math.abs(value) - 5, 0, 67)

// Skip the borders. They often show the edge of a rail or a shop display.
export function motionFrame(pixels: Uint8ClampedArray) {
  const gray = new Float32Array(sampleSide ** 2)
  const low = new Float32Array(side ** 2)
  let light = 0,
    energy = 0,
    dx = 0,
    dy = 0
  for (let y = 0; y < sampleSide; y++) {
    for (let x = 0; x < sampleSide; x++) {
      const k = y * sampleSide + x
      const value = (pixels[4 * k] + 2 * pixels[4 * k + 1] + pixels[4 * k + 2]) / 4
      gray[k] = value
      low[(y >> 1) * side + (x >> 1)] += value / 4
      if (y < 3 || y >= 69 || x < 12 || x >= 60) continue
      light += value
      energy += value * value
      if (x > 12) dx += edge(value - gray[k - 1])
      if (y > 3) dy += edge(value - gray[k - sampleSide])
    }
  }
  let sum = 0,
    squared = 0
  for (let y = 2; y < 34; y++)
    for (let x = 7; x < 29; x++) {
      const value = low[y * side + x]
      sum += value
      squared += value ** 2
    }
  const samples = 32 * 22
  const scale = Math.max(10, deviation(sum, squared, samples))
  for (let i = 0; i < low.length; i++) low[i] = (low[i] - sum / samples) / scale

  return {
    gray,
    low,
    brightness: light / (66 * 48),
    contrast: deviation(light, energy, 66 * 48),
    horizontal: dx / (66 * 47),
    vertical: dy / (65 * 48),
  }
}

type Frame = ReturnType<typeof motionFrame>

export function relativeMotion(a: Frame, b: Frame) {
  const { low: before } = a
  const { low: after } = b
  // A least-squares optical flow estimate accounts for a small shift of
  // the whole camera. The remaining changes are evidence of rotation.
  let xx = 0,
    yy = 0,
    xy = 0,
    tx = 0,
    ty = 0
  const n = 32 * 22
  const average = (p: number) => 0.5 * (before[p] + after[p])
  const gradients = new Float32Array(n * 3)
  let offset = 0
  for (let row = 2; row < 34; row++)
    for (let col = 7; col < 29; col++) {
      const p = row * side + col
      const x = 0.5 * (average(p + 1) - average(p - 1))
      const y = 0.5 * (average(p + side) - average(p - side))
      const d = after[p] - before[p]
      gradients[offset++] = x
      gradients[offset++] = y
      gradients[offset++] = d
      xx += x * x
      yy += y * y
      xy += x * y
      tx += x * d
      ty += y * d
    }
  xx += n * 0.0003
  yy += n * 0.0003
  const det = xx * yy - xy * xy
  const dx = (tx * yy - ty * xy) / det
  const dy = (ty * xx - tx * xy) / det
  let original = 0,
    residual = 0,
    coverage = 0,
    mass = 0
  for (let i = 0; i < gradients.length; i += 3) {
    const d = gradients[i + 2]
    const change = Math.abs(d - dx * gradients[i] - dy * gradients[i + 1])
    original += d * d
    residual += change * change
    coverage += Number(change > 0.17)
    mass += bounded(change - 0.085, 0, 1.315)
  }
  const rms = Math.sqrt(residual / n)
  const signal = Math.sqrt(original / n)
  const detail = Math.sqrt((xx + yy) / n)
  let difference = 0,
    movement = 0
  for (let y = 3; y < 69; y++)
    for (let x = 12; x < 60; x++) {
      const k = y * sampleSide + x
      const change = b.gray[k] - a.gray[k]
      difference += Math.abs(change - b.brightness + a.brightness)
      movement += bounded(Math.abs(change) - 6, 0, 66)
    }
  return [
    rms,
    signal,
    detail,
    Math.abs(dx),
    Math.abs(dy),
    mass / n,
    coverage / n,
    mass / (n * detail),
    rms / detail,
    rms / Math.max(0.001, signal),
    difference / (66 * 48),
    movement / (66 * 48),
    (a.horizontal + b.horizontal) / 2,
    (a.vertical + b.vertical) / 2,
    (a.contrast + b.contrast) / 2,
  ]
}

function smooth(input: number[][], steps: number) {
  let data = input
  for (let k = 0; k < steps; k++) {
    const source = data
    data = source.map((sample, i) => {
      const prev = source[Math.max(0, i - 1)],
        next = source[Math.min(source.length - 1, i + 1)]
      return sample.map((v, j) => 0.25 * (prev[j] + 2 * v + next[j]))
    })
  }
  return data
}

// A small trained regressor considers the current measurement and two
// neighborhoods in time. Its result is a positive relative rate, so the
// selected moments always move forward through the chosen clip.
function rate(values: number[]) {
  const { input, bias, output, offset } = turnWeights
  let sum = offset
  for (let j = 0; j < output.length; j++) {
    let neuron = bias[j]
    for (let i = 0; i < values.length; i++) neuron += input[i][j] * values[i]
    sum += output[j] * Math.tanh(neuron)
  }
  return Math.log1p(Math.exp(bounded(sum, -6, 6))) + 0.002
}

export function turnMoments(motion: number[][], intervals: number) {
  const count = motion.length
  const averages = motion[0].map((_, j) =>
    Math.max(0.0001, motion.reduce((sum, r) => sum + r[j], 0) / count),
  )
  const local = motion.map((row) => row.map((v, j) => Math.log(0.1 + Math.min(6, v / averages[j]))))
  const medium = smooth(local, 3)
  const wide = smooth(medium, 13)
  const speeds = local.map((here, i) => {
    const t = (i + 0.5) / count
    return rate([
      ...here,
      ...medium[i],
      ...wide[i],
      Math.abs(t - 0.5),
      Math.sin(t * Math.PI),
      Math.cos(t * Math.PI * 4),
    ])
  })
  const total = speeds.reduce((s, v) => s + v, 0)
  let at = 0,
    before = 0,
    shift = 0
  const positions = [0]
  for (let i = 1; i < intervals; i++) {
    const target = (i * total) / intervals
    while (at < count - 1 && before + speeds[at] < target) before += speeds[at++]
    const sample = (at + (target - before) / speeds[at]) / count
    positions.push(sample)
    shift = Math.max(shift, Math.abs(sample - i / intervals))
  }
  positions.push(1)
  // Leave a steady turn alone. Ease in the adjustment for small changes
  // that could just be an asymmetrical sleeve passing the camera.
  const weight = bounded((shift * 360 - 9.6) / 11.2, 0, 1)
  if (!weight || !Number.isFinite(weight)) return undefined
  return positions.map((p, i) => i / intervals + weight * (p - i / intervals))
}
