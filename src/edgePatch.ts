type MaskRegion = {
  rgba: Uint8ClampedArray
  alpha: Uint8Array
  width: number
  height: number
}

function distance(rgb: Uint8ClampedArray, i: number, j: number, light: number, color: number) {
  const r = rgb[4 * i] - rgb[4 * j]
  const g = rgb[4 * i + 1] - rgb[4 * j + 1]
  const b = rgb[4 * i + 2] - rgb[4 * j + 2]
  // Allow more variation along a lighting gradient than across a color change.
  const luma = Math.abs(r + 2 * g + b) / 4
  const chroma = Math.max(r, g, b) - Math.min(r, g, b)
  return Math.max(luma / light, chroma / color)
}

// A single tap can erase a small, exposed patch on the current cutout.
// Uncertain selections leave the original opacity and edit history intact.
export function eraseEdge({ rgba, alpha, width, height }: MaskRegion, x: number, y: number) {
  x = Math.floor(x)
  y = Math.floor(y)
  if (!(x >= 0 && x < width && y >= 0 && y < height)) return
  const seed = y * width + x
  if (alpha[seed] < 96) return
  let area = 0
  for (const a of alpha) if (a >= 96) area++

  // The two side sentinels prevent wrapping from one row to the next.
  function neighbors(i: number) {
    const col = i % width
    return [col ? i - 1 : -1, col + 1 < width ? i + 1 : -1, i - width, i + width]
  }

  // Require both similarity to the original tap and continuity across
  // adjacent pixels. Leave room for a soft, partially transparent rim.
  const found = new Uint8Array(alpha.length)
  const patch = [seed]
  found[seed] = 1
  for (let k = 0; k < patch.length; k++) {
    const i = patch[k]
    for (const j of neighbors(i)) {
      if (found[j] || !(alpha[j] >= 12)) continue
      // A reflective rim fades toward white. Relax only the seed color
      // tolerance in bright highlights, keeping the local edge test intact.
      const brightness = (rgba[4 * j] + 2 * rgba[4 * j + 1] + rgba[4 * j + 2]) / 4
      const highlight = Math.max(0, brightness - 216)
      const d = distance(rgba, seed, j, 106, 56 + 2 * highlight)
      if (d > 1 || (d > 0.4 && distance(rgba, i, j, 32, 23) > 1)) continue
      found[j] = 1
      patch.push(j)
      if (patch.length > area * 0.055) return
    }
  }

  // Break thin bridges such as a price tag string. Keep the interior
  // closest to the tap, then restore its rim inside the original patch.
  const size = Math.max(width, height)
  const pad = Math.max(1, Math.round(size / 275))
  let first = -1,
    nearest = (2 * pad + 1) ** 2
  for (const i of patch) {
    const col = i % width
    if (
      col < pad ||
      col + pad >= width ||
      !found[i - pad] ||
      !found[i + pad] ||
      !found[i - pad * width] ||
      !found[i + pad * width]
    )
      continue
    found[i] = 2
    const d = (col - x) ** 2 + (Math.floor(i / width) - y) ** 2
    if (d < nearest) {
      nearest = d
      first = i
    }
  }
  if (first < 0) return
  const selection = [first]
  found[first] = 3
  // Flood the interior (2) to completion, then grow the selection (3)
  // into the rim (1) one layer at a time using a fixed end index.
  function grow(start = 0, end?: number) {
    for (let k = start; k < (end ?? selection.length); k++) {
      for (const j of neighbors(selection[k])) {
        if (!found[j] || found[j] === 3 || (end === undefined && found[j] !== 2)) continue
        selection.push(j)
        found[j] = 3
      }
    }
  }
  grow()
  let start = 0
  for (let r = 0; r <= pad; r++) {
    const end = selection.length
    grow(start, end)
    start = end
  }
  if (found[seed] !== 3) return

  // Protect internal details (buttons, lettering) and long narrow straps.
  let edge = 0,
    left = width,
    right = 0,
    top = height,
    bottom = 0
  for (const i of selection) {
    left = Math.min(left, i % width)
    right = Math.max(right, i % width)
    top = Math.min(top, Math.floor(i / width))
    bottom = Math.max(bottom, Math.floor(i / width))
    if (neighbors(i).some((j) => !(alpha[j] >= 16))) edge++
  }
  if (edge < Math.sqrt(selection.length) * 0.8 || Math.max(right - left, bottom - top) > size * 0.5)
    return

  const next = alpha.slice()
  for (const i of selection) next[i] = 0

  // A different-colored hook can now be detached. Only inspect remnants
  // directly touching this selection, and stop exploring larger components.
  const visited = new Uint8Array(alpha.length)
  const limit = Math.min(area * 0.02, selection.length * 0.7)
  function inspect(i: number) {
    if (!next[i] || visited[i]) return
    const piece = [i]
    visited[i] = 1
    for (let k = 0; k < piece.length; k++) {
      for (const j of neighbors(piece[k])) {
        if (!next[j]) continue
        if (visited[j] === 2 || piece.length >= limit) {
          for (const pixel of piece) visited[pixel] = 2
          return
        }
        if (!visited[j]) {
          visited[j] = 1
          piece.push(j)
        }
      }
    }
    for (const pixel of piece) next[pixel] = 0
  }
  let outside = 0,
    inside = 0
  for (const i of selection) {
    for (const j of neighbors(i)) {
      inspect(j)
      if (!(alpha[j] >= 96)) outside++
      else if (next[j]) inside++
    }
  }
  // Count transparent neighbors including the soft rim as evidence of
  // exposure. Cap the edit, including detached fragments, at 4% of opaque pixels.
  if (inside > outside) return
  let erased = 0
  for (let i = 0; i < alpha.length; i++) if (alpha[i] >= 96 && !next[i]) erased++
  return erased <= area * 0.04 ? next : undefined
}
