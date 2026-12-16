// Give a framing hint only when a 64 px preview has a recognizable, simple
// backdrop. The hint stays advisory and never starts or stops a recording.
export const hintSize = 64
export type TurnHint = 'closer' | 'edges' | 'light'

function percentile(counts: Uint16Array, rank: number) {
  for (let value = 0; value < counts.length; value++) {
    rank -= counts[value]
    if (rank <= 0) return value
  }
  return counts.length - 1
}

export function framingHint(rgba: Uint8ClampedArray, ratio: number): TurnHint | undefined {
  const n = hintSize
  const rim = [new Uint16Array(256), new Uint16Array(256), new Uint16Array(256)]
  const light = new Uint16Array(256)
  let sum = 0,
    samples = 0
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = 4 * (n * y + x)
      const value = Math.round((rgba[i] + rgba[i + 1] + rgba[i + 2]) / 3)
      light[value]++
      sum += value
      if (x < 3 || x >= n - 3 || y < 3 || y >= n - 3) {
        for (let j = 0; j < 3; j++) rim[j][rgba[i + j]]++
        samples++
      }
    }
  if (sum < 40 * n * n && percentile(light, 0.95 * n * n) < 63) return 'light'
  const [r, g, b] = rim.map((hist) => percentile(hist, samples / 2))
  const distances = new Uint8Array(n * n)
  const background = new Uint16Array(256)
  const total = new Uint16Array(256)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = 4 * (n * y + x)
      const delta = Math.max(Math.abs(rgba[i] - r), Math.abs(rgba[i + 1] - g), Math.abs(rgba[i + 2] - b))
      if (x < 3 || x >= n - 3 || y < 3 || y >= n - 3) background[delta]++
      distances[n * y + x] = delta
      total[delta]++
    }
  const contrast = percentile(total, n * n * 0.995)
  if (percentile(background, samples / 2) > 11 || contrast < 55) return
  const limit = Math.max(34, contrast * 0.24)
  const rows = new Uint8Array(n),
    columns = new Uint8Array(n)
  let count = 0
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (distances[n * y + x] <= limit) continue
      rows[y]++
      columns[x]++
      count++
    }
  // Ignore isolated noise. Wide, narrow garments need room along the
  // longer axis, so measure both relative to the short edge of the video.
  if (count < 30 || count > n * n * 0.75) return
  const extent = (line: Uint8Array) => {
    let lo = n,
      hi = 0
    for (let i = 0; i < n; i++)
      if (line[i] >= 2) {
        lo = Math.min(lo, i)
        hi = i + 1
      }
    return { length: (hi - lo) / n, margin: Math.min(lo, n - hi) }
  }
  const w = extent(columns),
    h = extent(rows)
  if (Math.min(w.length, h.length) < 0.08) return
  if (Math.min(w.margin, h.margin) < 3) return 'edges'
  if (Math.max(w.length * Math.max(ratio, 1), h.length * Math.max(1, 1 / ratio)) < 0.41) return 'closer'
}
