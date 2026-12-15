import { fitPhoto, fullPhoto, type Bounds, type Size } from './cropGeometry.ts'

// Coordinates refer to the displayed photograph, not its letterbox. Leave room
// for a finger around each badge, especially where two layers were detected
// at the same spot or a user made a second crop of the same piece.
export const markerSize = 38
export function scanMarkers(source: Size, area: Size, regions: (Bounds | undefined)[]) {
  const frame = fitPhoto(source, area)
  const half = markerSize / 2
  const points: { x: number; y: number }[] = []
  const clamp = (x: number, max: number) => Math.max(half, Math.min(max - half, x))
  for (const box of regions) {
    const { left, top, right, bottom } = box ?? fullPhoto
    const x = clamp(
      (area.width - frame.width) / 2 + frame.width * (left + 0.36 * (right - left)),
      area.width,
    )
    const y = clamp(
      (area.height - frame.height) / 2 + frame.height * (top + 0.35 * (bottom - top)),
      area.height,
    )
    const available = (px: number, py: number) =>
      !points.some((p) => Math.max(Math.abs(p.x - px), Math.abs(p.y - py)) < markerSize)
    let best = { x, y }
    if (!available(x, y)) {
      let distance = Infinity
      for (let py = half; py <= area.height - half; py += 5) {
        for (let px = half; px <= area.width - half; px += 5) {
          const d = (x - px) ** 2 + (y - py) ** 2
          if (d < distance && available(px, py)) {
            distance = d
            best = { x: px, y: py }
          }
        }
      }
    }
    points.push(best)
  }
  return points
}
