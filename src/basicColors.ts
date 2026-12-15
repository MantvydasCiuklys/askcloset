// Display colors only. User-selected labels drive the shopping comparison.
export const basicColors: Record<string, string> = {
  Black: '#27272b',
  White: '#f4f3ef',
  Cream: '#eee3cd',
  Gray: '#909096',
  Navy: '#283958',
  Blue: '#536f98',
  'Light blue': '#b0c9e4',
  Red: '#b71932',
  Pink: '#e3a9b5',
  Yellow: '#edcc72',
  Green: '#47765c',
  Olive: '#74764b',
  Brown: '#754c38',
  Beige: '#c9ae8b',
  Purple: '#7d5899',
  Burgundy: '#6f243b',
}

// Original shade, midtone and contrast calibrated on the bundled cutouts.
// Map the original lightness to the selected color while preserving the alpha
// channel, drape and fabric detail. Never transform an uploaded photo.
const tones: Record<string, [string, number, number]> = {
  tee: ['White', 213, 1.8],
  jeans: ['Blue', 114, 0.94],
  knit: ['Red', 54, 1.9],
  pants: ['Black', 27, 2.55],
  shirt: ['Light blue', 183, 1.22],
  blazer: ['Gray', 95, 1.22],
  cherry: ['Red', 43, 1.5],
  dress: ['Black', 20, 2.3],
  utility: ['Olive', 107, 0.93],
  satin: ['Cream', 175, 0.94],
  trench: ['Beige', 143, 1.05],
  bomber: ['Brown', 45, 1.15],
  blackbag: ['Black', 37, 1.26],
  tote: ['Brown', 40, 1.34],
}
export function tintFor(template: string, color: string) {
  const tone = tones[template]
  const key = Object.keys(basicColors).find((name) => name.toLowerCase() === color.trim().toLowerCase())
  if (!tone || !key || key === tone[0]) return
  const hex = basicColors[key]
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  const luminance = (rgb[0] + rgb[1] + rgb[2]) / 3
  const gain = tone[2] * Math.min(1, 0.52 + luminance / 200)
  const rows = rgb.flatMap((channel) => {
    const factor = gain * (0.6 + (0.4 * channel) / luminance)
    return [factor / 3, factor / 3, factor / 3, 0, (channel - factor * tone[1]) / 255]
  })
  return [...rows, 0, 0, 0, 1, 0]
}
