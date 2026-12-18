import type { Piece } from './stylist.ts'

type Placement = [Piece | undefined, number, number, number, number, number]
export function layout(items: Piece[]): Placement[] {
  const part = (kind: string) => items.find((p) => p.category === kind)
  const [dress, outer, top, bottom, shoes, bag, acc] = [
    'Dresses',
    'Outerwear',
    'Tops',
    'Bottoms',
    'Shoes',
    'Bags',
    'Accessories',
  ].map(part)
  const main = dress ?? bottom
  const shirt = outer ?? top
  const pair = items.length < 3
  const twoLayer = !!outer && !!top
  const long = (outer?.template ?? outer?.id) === 'trench'
  const isSmall = (acc?.template ?? acc?.id) === 'hoops'
  if (pair)
    return items.map((p, i) => [
      p,
      items.length === 1 ? 345 : i ? 470 : 220,
      235,
      items.length === 1 ? 420 : 236,
      360,
      i ? 7 : -7,
    ])
  const pants: Placement = [main, shirt ? 491 : 311, 238, dress ? 180 : 206, 405, shirt ? 10 : -7]
  const layer: Placement = [
    shirt,
    main ? (twoLayer ? 207 : 223) : 325,
    long ? 227 : 182,
    long ? 230 : twoLayer ? 255 : 315,
    long ? 385 : twoLayer ? 269 : 299,
    -9,
  ]
  const second: Placement = [twoLayer ? top : undefined, 321, 200, 163, 181, 4]
  const handbag: Placement = [
    bag,
    main && shirt ? 146 : shirt ? 132 : 501,
    long ? 361 : 338,
    150,
    159,
    -12,
  ]
  const shoe: Placement = [
    shoes,
    main && shirt ? 322 : shirt ? 512 : 341,
    main && shirt ? 370 : 352,
    197,
    143,
    -12,
  ]
  const extra: Placement = [
    acc,
    shirt ? 375 : 150,
    isSmall ? 90 : 70,
    isSmall ? 77 : 99,
    isSmall ? 72 : 62,
    16,
  ]
  if (!main && !shirt)
    return [
      [bag, 248, 184, 257, 253, -7],
      [acc, 488, 154, 168, 122, 9],
      [shoes, 418, 342, 229, 170, -9],
    ]
  if (!shirt && main) {
    extra[1] = 475
    extra[2] = 104
    handbag[1] = 163
    handbag[2] = 259
    shoe[1] = 489
    shoe[2] = 333
  }
  if (!bag) {
    shoe[1] = main && shirt ? 241 : shoe[1]
  }
  if (shoes?.id === 'burgundy') {
    shoe[3] = 186
    shoe[4] = 120
    shoe[2] = 377
  }
  return [pants, layer, second, handbag, shoe, extra]
}
export const backgrounds = ['#eeebf9', '#f4e9df', '#e7edf5', '#f2ebdf', '#f3e7ec']
