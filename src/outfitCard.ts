import type { CardImage, CardNode, CardScene, CardText } from './cardScene.ts'
import { basicColors, knownColor, sameIllustration } from './basicColors.ts'
import { layout } from './collageLayout.ts'
import { occasions, type Occasion, type Piece } from './stylist.ts'

export const cardColors = {
  Lilac: ['#eee8fc', '#f6eee5', '#7441b5'],
  Sand: ['#f6eadd', '#edeef5', '#96502e'],
  Sky: ['#e1eff8', '#f9ebeb', '#315e8c'],
} as const
export type CardColor = keyof typeof cardColors
export type OutfitCardSource = {
  items: Piece[]
  occasion: Occasion
  sample?: boolean
  find?: Piece
  owned?: Piece
}

const ink = '#281f31'
const soft = '#6c6770'
const subject = {
  Tops: 'Top',
  Bottoms: 'Bottoms',
  Shoes: 'Shoes',
  Dresses: 'Dress',
  Outerwear: 'Outerwear',
  Bags: 'Bag',
  Accessories: 'Accessory',
}

type Placement = [Piece | undefined, number, number, number, number, number]
function portrait(items: Piece[]): Placement[] {
  const pick = (name: Piece['category']) => items.find((p) => p.category === name)
  const dress = pick('Dresses'),
    bottom = pick('Bottoms'),
    top = pick('Tops'),
    outer = pick('Outerwear')
  const bag = pick('Bags'),
    shoe = pick('Shoes'),
    extra = pick('Accessories')
  const layer = outer ?? top
  const long = (layer?.template ?? layer?.id) === 'trench'
  return [
    [
      dress ?? bottom,
      layer ? 105 : 78,
      layer ? 126 : 104,
      layer ? 78 : 96,
      layer ? 156 : 179,
      layer ? 9 : -6,
    ],
    [layer, long ? 52 : 58, long ? 92 : 66, long ? 85 : 103, long ? 161 : 104, -9],
    [outer ? top : undefined, 85, 75, 67, 68, 6],
    [bag, 30, 159, 48, 57, -11],
    [shoe, bag ? 86 : 67, 217, 87, 53, -9],
    [extra, 124, 33, 40, 37, 12],
  ]
}

// A restored or partially assembled outfit can have unusual slot combinations.
// Never silently drop a piece just because the usual collage has no place for it.
function grid(items: Piece[], w: number, h: number): Placement[] {
  const columns = Math.max(1, Math.round(Math.sqrt((items.length * w) / h)))
  const rows = Math.ceil(items.length / columns)
  const cw = w / columns,
    ch = h / rows
  return items.map((piece, i) => {
    const count = Math.min(columns, items.length - Math.floor(i / columns) * columns)
    return [
      piece,
      ((i % columns) + 0.5 + (columns - count) / 2) * cw,
      (Math.floor(i / columns) + 0.5) * ch,
      cw * 0.84,
      ch * 0.84,
      i % 2 ? 5 : -5,
    ]
  })
}

function board(items: Piece[], x: number, y: number, width: number, height: number, paired: boolean) {
  const sourceW = paired ? 156 : 690,
    sourceH = paired ? 250 : 488
  let positions = paired ? portrait(items) : layout(items)
  if (items.some((item) => !positions.some(([placed]) => placed === item)))
    positions = grid(items, sourceW, sourceH)
  const scale = Math.min(width / sourceW, height / sourceH)
  const images: CardImage[] = []
  for (const [piece, cx, cy, w, h, angle] of positions) {
    if (!piece) continue
    images.push({
      kind: 'image',
      piece,
      angle,
      shadow: true,
      x: x + width / 2 + (cx - sourceW / 2 - w / 2) * scale,
      y: y + height / 2 + (cy - sourceH / 2 - h / 2) * scale,
      width: w * scale,
      height: h * scale,
    })
  }
  return images
}

export function canCompareCard({ items, find, owned }: OutfitCardSource) {
  return !!(
    find &&
    owned &&
    items.length > 1 &&
    find.id !== owned.id &&
    !sameIllustration(find, owned) &&
    (!find.photo || find.photo !== owned.photo) &&
    (items[0].id === find.id || items[0].id === owned.id)
  )
}

export function outfitCard(source: OutfitCardSource, color: CardColor, compare: boolean): CardScene {
  const { items, sample, find, owned } = source
  const [primary, secondary, accent] = cardColors[color]
  const pair = compare && canCompareCard(source)
  const shopping = !!find && find.id === items[0]?.id
  const heading = pair
    ? 'Which look?'
    : shopping
      ? 'Should I get it?'
      : sample
        ? 'Outfit idea'
        : 'From my closet'
  const nodes: CardNode[] = []
  function text(
    text: string,
    x: number,
    y: number,
    width: number,
    height: number,
    size: number,
    font: CardText['font'],
    color = ink,
    align: CardText['align'] = 'left',
    spacing = 0,
  ) {
    nodes.push({ kind: 'text', text, x, y, width, height, size, font, color, align, spacing })
  }
  function tile(x: number, y: number, width: number, height: number, radius: number, fill: string) {
    nodes.push({ kind: 'tile', x, y, width, height, radius, fill })
  }
  nodes.push({ kind: 'brand', x: 20, y: 20, width: 100 })
  const occasion = occasions.includes(source.occasion) ? source.occasion : 'Everyday'
  text(occasion.toUpperCase(), 168, 19, 172, 22, 10, 'b', accent, 'right', 1.6)
  text(heading, 18, 49, 324, 58, 39, 'h', ink, 'left', -1.65)
  const all = pair && find && owned ? [find, owned, ...items.slice(1)] : items
  if (pair && find && owned) {
    const sides = [find, owned]
    for (const [i, lead] of sides.entries()) {
      const left = i ? 185 : 15
      tile(left, 118, 160, 252, 18, i ? secondary : primary)
      nodes.push(...board([lead, ...items.slice(1)], left + 4, 124, 152, 240, true))
      text(
        i ? (sample ? 'B   Sample option' : 'B   Already mine') : 'A   New find',
        left,
        371,
        160,
        37,
        14,
        's',
        ink,
        'center',
        -0.25,
      )
    }
  } else {
    tile(15, 118, 330, 252, 20, primary)
    nodes.push(...board(items, 12, 124, 336, 238, false))
    const descriptor =
      shopping && find
        ? 'New find · ' + subject[find.category]
        : items.length + (items.length === 1 ? ' piece' : ' pieces')
    text(descriptor, 20, 371, 255, 38, 15, 's', ink, 'left', -0.3)
  }
  tile(20, 410, 320, 0.8, 0, '#e8e5ec')
  const footer = sample
    ? 'Sample wardrobe'
    : all.some((p) => !!p.template)
      ? 'Includes reference images'
      : 'Wardrobe photos'
  text(footer, 20, 410, 228, 38, 11, 'm', soft)
  const swatches = [
    ...new Set(
      all
        .map((p) => basicColors[knownColor(p.color) ?? p.color])
        .filter((hex) => typeof hex === 'string'),
    ),
  ].slice(0, 6)
  swatches.forEach((hex, i) => {
    const left = 340 - 16 * (swatches.length - i)
    tile(left, 422, 14, 14, 7, '#ded9e2')
    tile(left + 0.6, 422.6, 12.8, 12.8, 6.4, hex)
  })
  return { width: 360, height: 450, background: '#fffefd', nodes }
}
