// Coordinates are fractions of the uncropped image. Layout changes cannot shift a selection.
export type Bounds = { left: number; top: number; right: number; bottom: number }
export type Size = { width: number; height: number }
export type Grip = 'move' | 'nw' | 'ne' | 'sw' | 'se'
export const fullPhoto: Bounds = { left: 0, top: 0, right: 1, bottom: 1 }
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

export function fitPhoto(image: Size, area: Size): Size {
  const scale = Math.min(area.width / image.width, area.height / image.height)
  return { width: image.width * scale, height: image.height * scale }
}

export function adjustCrop(bounds: Bounds, grip: Grip, dx: number, dy: number, frame: Size): Bounds {
  const { left, top, right, bottom } = bounds
  const x = dx / frame.width,
    y = dy / frame.height
  if (grip === 'move') {
    const tx = clamp(x, -left, 1 - right)
    const ty = clamp(y, -top, 1 - bottom)
    return { left: left + tx, top: top + ty, right: right + tx, bottom: bottom + ty }
  }
  // Keep the grab handles apart and permit narrow selections in tall screenshots.
  const w = Math.min(0.45, 54 / frame.width, right - left)
  const h = Math.min(0.45, 54 / frame.height, bottom - top)
  return {
    left: grip.endsWith('w') ? clamp(left + x, 0, right - w) : left,
    top: grip.startsWith('n') ? clamp(top + y, 0, bottom - h) : top,
    right: grip.endsWith('e') ? clamp(right + x, left + w, 1) : right,
    bottom: grip.startsWith('s') ? clamp(bottom + y, top + h, 1) : bottom,
  }
}

export function scaleCrop(bounds: Bounds, shrink: boolean, frame: Size): Bounds {
  const step = shrink ? 0.05 : -0.05
  const first = adjustCrop(bounds, 'nw', step * frame.width, step * frame.height, frame)
  return adjustCrop(first, 'se', -step * frame.width, -step * frame.height, frame)
}

export function cropPixels(bounds: Bounds, image: Size) {
  const originX = clamp(Math.round(bounds.left * image.width), 0, image.width - 1)
  const originY = clamp(Math.round(bounds.top * image.height), 0, image.height - 1)
  return {
    originX,
    originY,
    width: clamp(Math.round(bounds.right * image.width) - originX, 1, image.width - originX),
    height: clamp(Math.round(bounds.bottom * image.height) - originY, 1, image.height - originY),
  }
}

// Bounds on a capture always refer to the unrotated original. The scan map
// can then keep its numbered markers aligned after editing one garment.
export function rotateBounds(bounds: Bounds, quarterTurns: number): Bounds {
  let result = bounds
  for (let i = 0; i < ((quarterTurns % 4) + 4) % 4; i++) {
    result = { left: 1 - result.bottom, top: result.left, right: 1 - result.top, bottom: result.right }
  }
  return result
}
