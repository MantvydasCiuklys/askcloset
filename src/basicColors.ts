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
  Gold: '#cc9f48',
  Silver: '#bdc1c6',
  Charcoal: '#494549',
  Tan: '#ad7443',
  Orange: '#de662b',
  Mint: '#a2ccbe',
  Lavender: '#bba1dd',
  Teal: '#197573',
  Ivory: '#f5eddc',
  Khaki: '#a2966e',
  Maroon: '#642036',
  Camel: '#b78354',
  Coral: '#e7776b',
  Lilac: '#b499d8',
}

// Everyday names for the shades above.
export const aliases: Record<string, string> = {
  grey: 'Gray',
  'navy blue': 'Navy',
  'dark blue': 'Navy',
  'sky blue': 'Light blue',
  'baby blue': 'Light blue',
  'off white': 'Cream',
  'olive green': 'Olive',
  'dark red': 'Burgundy',
  'wine red': 'Burgundy',
  wine: 'Burgundy',
  bordeaux: 'Burgundy',
  mustard: 'Yellow',
  rust: 'Orange',
  terracotta: 'Orange',
  taupe: 'Beige',
  sand: 'Beige',
  nude: 'Beige',
  ecru: 'Cream',
  oatmeal: 'Cream',
  chocolate: 'Brown',
  cognac: 'Tan',
  sage: 'Green',
  emerald: 'Green',
  turquoise: 'Teal',
  indigo: 'Navy',
  violet: 'Purple',
  plum: 'Purple',
  fuchsia: 'Pink',
  blush: 'Pink',
}

// The listed shade a typed color stands for, such as Gray for "grey".
export function knownColor(label: string): string | undefined {
  const name = label
    .trim()
    .toLowerCase()
    .replace(/[-‐‑–—\s]+/g, ' ')
  return Object.keys(basicColors).find((color) => color.toLowerCase() === name) ?? aliases[name]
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
  sneakers: ['White', 199, 0.96],
  boots: ['Black', 43, 1.12],
  loafers: ['Brown', 52, 1.02],
  heels: ['Beige', 160, 0.92],
  redbag: ['Burgundy', 34, 1.2],
  glasses: ['Black', 33, 1.38],
  hoops: ['Gold', 156, 1.04],
}
export function tintFor(template: string, color: string) {
  const tone = tones[template]
  const key = knownColor(color)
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

// Compare the rendered reference, including the original shade when a label
// cannot be tinted. Identical artwork doesn't show a real visual difference.
export function sameIllustration(
  a: { template?: string; photo?: string; id: string; color: string },
  b: { template?: string; photo?: string; id: string; color: string },
) {
  if (a.photo || b.photo) return false
  const source = a.template ?? a.id
  if (source !== (b.template ?? b.id)) return false
  const tintA = a.template ? tintFor(source, a.color) : undefined
  const tintB = b.template ? tintFor(source, b.color) : undefined
  return tintA && tintB ? tintA.every((v, i) => v === tintB[i]) : tintA === tintB
}
