export type NumericField = boolean | 'integer'

// The iOS punctuation keyboard has a Return key. Number pads on Android and
// mobile browsers offer a decimal separator only when a price needs it.
export function fieldKeyboard(numeric: NumericField, platform: string) {
  if (!numeric) return 'default'
  if (platform === 'ios') return 'numbers-and-punctuation'
  return numeric === 'integer' ? 'number-pad' : 'decimal-pad'
}

type Frame = { screenY: number; height: number; width: number }

export function compactKeyboard(width: number, height: number, frame?: Frame) {
  if (!frame || frame.height <= 0 || frame.screenY <= 0) return false
  // Floating keyboards do not cover the full bottom edge. Android may have
  // already reduced the window height. Never subtract the keyboard twice.
  if (frame.width < width * 0.8 || frame.screenY + frame.height < height - 48) return false
  return Math.min(height, frame.screenY) < 230
}

// Native measureLayout gives the field's position in content coordinates.
// Leave room for its label, and let tall multiline inputs scroll internally.
export function fieldOffset(y: number, viewport: number, top: number, height: number) {
  if (viewport <= 0 || height <= 0) return y
  const gap = Math.max(0, Math.min(20, (viewport - height) / 2))
  if (top < y + gap || height >= viewport) return Math.max(0, top - gap)
  return Math.max(y, top + height + gap - viewport)
}
