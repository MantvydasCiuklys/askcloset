import { basicCatalog, basicName, basicPiece, type Basic } from './basics.ts'
import { aliases, basicColors } from './basicColors.ts'
import { fabricsInEnglish, garmentsInEnglish, shadesInEnglish } from './foreignWords.ts'
import { namedKind } from './kinds.ts'
import { fixTypos } from './typos.ts'
import type { Category, Piece } from './stylist.ts'

// Match whole words, resolving compound names before individual words.
// The third column lists looser shape references that need confirmation.
const names: [string, RegExp, RegExp?][] = [
  [
    'dress',
    /\b(dresses|dress|sundresses|sundress|gowns?)\b(?! (shirts?|shoes?|pants|trousers?))/,
    /\b(jumpsuits?|rompers?)\b/,
  ],
  ['bomber', /\bbombers?\b/],
  ['blazer', /\b(blazers?|suit jackets?|sport coats?)\b/],
  ['trench', /\btrench(?:coats?)?\b/, /\b(coats?|overcoats?|raincoats?|peacoats?)\b/],
  ['utility', /\bjackets?\b/, /\b(parkas?|puffers?|anoraks?|windbreakers?)\b/],
  ['tote', /\b(totes?|shoppers?)\b/],
  ['redbag', /\b(shoulder bags?|cross ?body)\b/, /\bclutch(?:es)?\b/],
  ['blackbag', /\b(hand ?bags?|purses?|bags?)\b/, /\b(backpacks?|rucksacks?)\b/],
  ['satin', /\bskirts?\b/, /\bminiskirts?\b/],
  ['jeans', /\bjeans?\b/, /\bdungarees\b/],
  [
    'pants',
    /\b(trousers?|pants|chinos|slacks)\b/,
    /\b(shorts|joggers|sweatpants|leggings|(?:track ?suit|sweat|track) bottoms|culottes)\b/,
  ],
  ['boots', /\b(boots?|booties)\b/],
  ['heels', /\b(heels?|slingbacks?|pumps?|stilettos?)\b/, /\b(sandals?|wedges)\b/],
  [
    'loafers',
    /\bloafers?\b/,
    /\b(flats?|brogues?|oxford shoes?|dress shoes?|mules?|espadrilles?|moccasins?)\b/,
  ],
  ['sneakers', /\b(sneakers?|trainers?|running shoes?)\b/, /\bshoes?\b/],
  ['cherry', /\b(cardigans?|cardis?)\b/],
  [
    'knit',
    /\b(sweaters?|jumpers?|pullovers?|(?:turtle|polo|roll) ?necks?)\b/,
    /\b(hoodies?|sweatshirts?)\b/,
  ],
  ['tee', /\b(t ?shirts?|tees?)\b/, /\b(tanks?|camisoles?|camis?|polo|tops?|bodysuits?)\b/],
  ['shirt', /\b(shirts?|button (downs?|ups?)|oxford)\b/, /\bblouses?\b/],
  ['glasses', /\b(sunglasses|shades)\b/, /\b(eyeglasses|glasses)\b/],
  ['hoops', /\bhoops?\b/, /\bearrings?\b/],
  ['knit', /\b(knitwear|knits?)\b/],
  // Well-known models say what they are, unless the text names another piece, as in "Converse tee".
  [
    'sneakers',
    /\b(air (?:force|max)(?: ones?)?|jordans?|stan smiths?|sambas?|gazelles?|superstars|new balances?|converse|chuck taylors?|old skools?)\b/,
  ],
  ['boots', /\b(?:doc|dr\.?) martens\b/],
  ['heels', /(?!)/, /\bbirkenstocks?\b/],
  ['jeans', /\blevi'?s 5\d\d\b/],
  // These say little about the shape unless nothing more specific was named.
  ['utility', /(?!)/, /\b(vests?|gilets?|waistcoats?|overshirts?|shackets?|fleeces?|coveralls?)\b/],
]

const colors = new Map(Object.keys(basicColors).map((color) => [color.toLowerCase(), color]))
const shades = new RegExp(
  '\\b(' + [...Object.keys(aliases), ...colors.keys()].join('|').replace(/ /g, '[-‐‑–—\\s]+') + ')\\b',
  'i',
)

const amount = String.raw`(\d{1,6}(?:[.,]\d{1,2})?)(?![\d.,]*\d)`
const signed = new RegExp(`€\\s*${amount}`)
const euros = new RegExp(`(^|[^\\d.,])${amount}\\s*(?:€(?!\\s*\\d)|eur(?:os?)?\\b)`, 'i')
// Two decimals read as a price even without a sign. Sizes such as 42.5 have one.
const cents = /(^|[^\d.,])(\d{1,4}[.,]\d{2})(?![\d.,]*\d)(?!\s*(?:[£$%]|[a-z]{1,3}\b))/i
const notEuros = /(?:[£$] ?|\b(?:sizes?|eu|uk|us) )$/i

// Older Safari versions can't read a pattern that looks behind. One of those anywhere
// in the app stops all of it from loading, so the text before a price is checked here.
function writtenPrice(text: string) {
  const first = signed.exec(text)
  if (first) return { value: first[1], start: first.index, end: first.index + first[0].length }
  for (const pattern of [euros, cents]) {
    const match = pattern.exec(text)
    if (!match) continue
    const start = match.index + match[1].length
    if (pattern === cents && notEuros.test(text.slice(0, start))) continue
    return { value: match[2], start, end: match.index + match[0].length }
  }
}

// A price written into the description, such as "navy blazer €89".
export const describedPrice = (text: string) => writtenPrice(text)?.value

export function withoutPrice(text: string) {
  const price = writtenPrice(text)
  if (!price) return text
  const rest = text.slice(0, price.start) + ' ' + text.slice(price.end)
  return rest.replace(/\(\s*\)|[-–—:]\s*$/, '').trim()
}

// Preserve extra details and unconfirmed shapes when changing a swatch.
export function setFindColor(text: string, color: string) {
  return shades.test(text) ? text.replace(shades, color) : [color, text.trim()].filter(Boolean).join(' ')
}
const fabrics =
  /\b((?:merino wool|faux leather|cotton|wool|linen|leather|silk|denim|cashmere|suede|polyester|nylon|satin|fleece|corduroy|velvet|canvas|viscose|rayon|acrylic|tweed)(?: blend)?)\b/

function findShape(words: string, category?: Category) {
  for (const [template, exact, similar] of names) {
    const matched = exact.test(words)
    if (!matched && !similar?.test(words)) continue
    const item = basicCatalog.find((b) => b.template === template)
    if (!item || (category && item.category !== category)) continue
    const kind = namedKind(template, words)
    return { basic: item, approximate: !matched, kind }
  }
}

// Brands named after a garment, which often make something else.
const brands =
  /\b((calvin klein|tommy|pepe|armani|versace|trussardi|replay|guess) jeans|pull ?(and|&)? ?bear|polo ralph lauren|converse|jordan)\b/g

export function describeFind(text: string, category?: Category) {
  const words = text
    .toLowerCase()
    .replace(/[-‐‑–—\s]+/g, ' ')
    .replace(/’/g, "'")
    .replace(/\bjean (?=(jacket|shirt|skirt|dress|vest)s?\b)/g, 'denim ')
  // "Sneakers with a green heel" are sneakers. A detail names the piece only if nothing else does.
  const named = words.replace(brands, ' ')
  const { basic, approximate, kind } = findShape(named.split(' with ')[0], category) ??
    findShape(named, category) ??
    findShape(garmentsInEnglish(named), category) ??
    findShape(words, category) ?? { basic: undefined, approximate: false, kind: undefined }
  const shade = (words.match(shades) ?? shadesInEnglish(text).match(shades))?.[0]
  const color = shade ? (aliases[shade] ?? colors.get(shade)) : undefined
  const fabric = (words.match(fabrics) ?? fabricsInEnglish(text).match(fabrics))?.[0]
  const material = fabric && fabric[0].toUpperCase() + fabric.slice(1)
  return { basic, approximate, kind, color, material }
}

export const wholeSuit = 'a whole suit'
// Things people wear that the illustrations don't cover. A photo can check any of them.
const unpictured: [string, RegExp][] = [
  ['a scarf', /\b(scarf|scarves|shawls?|bandanas?)\b/],
  ['a belt', /\bbelts?\b/],
  ['a hat', /\b(hats?|caps?|beanies?|berets?|fedoras?)\b/],
  ['gloves', /\b(gloves?|mittens?)\b/],
  ['swimwear', /\b(swimsuits?|swimwear|swim ?shorts|bikinis?|trunks)\b/],
  ['socks or tights', /\b(socks?|tights|stockings|hosiery|pantyhose)\b/],
  ['a watch', /\bwatch(?:es)?\b/],
  ['jewelry', /\b(necklaces?|bracelets?|rings?|pendants?|brooch(?:es)?|jewell?e?ry)\b/],
  ['a tie', /\b(neck|bow)?ties?\b/],
  ['sleepwear', /\b(pyjamas?|pajamas?|nightgowns?|bathrobes?)\b/],
  ['underwear', /\b(underwear|bras?|bralettes?|briefs|boxers|lingerie)\b/],
  ['a wallet', /\b(wallets?|card ?holders?)\b/],
  ['a kimono', /\bkimonos?\b/],
  ['flip-flops or slippers', /\b(flip[ -]?flops?|slides|sliders|slippers?|clogs?|crocs)\b/],
  ['an umbrella', /\bumbrellas?\b/],
  [wholeSuit, /\b(track ?)?suits?\b/],
]
export function withoutPicture(text: string) {
  const words = (text + ' ' + garmentsInEnglish(text)).toLowerCase()
  return unpictured.find(([, pattern]) => pattern.test(words))?.[0]
}

// For text someone types themselves. A corrected word is a guess, so ask about the shape.
export function describeTyped(text: string, category?: Category) {
  const hint = describeFind(text, category)
  if ((hint.basic && hint.color) || withoutPicture(text)) return { ...hint, corrected: false }
  const fixed = fixTypos(text)
  if (fixed === text) return { ...hint, corrected: false }
  const { basic, approximate, kind, color, material } = describeFind(fixed, category)
  const shape = hint.basic ? hint : { basic, kind, approximate }
  return {
    ...shape,
    color: hint.color ?? color,
    material: hint.material ?? material,
    corrected: shape.basic !== hint.basic || (!hint.color && !!color),
  }
}

// A text description can specify more colors than the starter palette.
// Keep the template’s shape and default style, never its image features.
export function describedPiece(
  basic: Basic,
  color: string,
  id: string,
  material?: string,
  kind?: string,
): Piece {
  const reference = basicPiece(basic.template, basic.color, id)
  return {
    ...reference,
    color,
    name: kind ? color + ' ' + kind : basicName(basic, color),
    material: material ?? reference.material,
  }
}

// Resolve synonyms before counting colors in a store link. Two spelling
// variants of the same shade need no extra choice from the shopper.
export function findShades(text: string) {
  const all = new RegExp(shades.source, 'gi')
  const names =
    text
      .toLowerCase()
      .replace(/[-‐‑–—\s]+/g, ' ')
      .match(all) ??
    shadesInEnglish(text).match(all) ??
    []
  return [...new Set(names.map((name) => aliases[name] ?? colors.get(name)))]
}
