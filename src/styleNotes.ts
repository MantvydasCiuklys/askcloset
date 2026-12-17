import { knownFabric } from './fabric.ts'
import type { Category, Occasion, Piece, Weather } from './stylist.ts'

// Use the garment terms we recognize. Free-form names can include notes,
// brand names or an entire receipt. Never copy them into the stylist's voice.
const terms: Record<Category, [RegExp, string]> = {
  Tops: [
    /\b(t[ ‐‑-]?shirt|tee|tank top|crop top|shirt|sweater|jumper|cardigan|hoodie|blouse|sweatshirt)\b/,
    'top',
  ],
  Bottoms: [/\b(jeans|trousers|pants|chinos|shorts|leggings|skirt|sweatpants|joggers)\b/, 'bottoms'],
  Outerwear: [/\b(blazer|trench coat|trench|bomber|jacket|coat|parka|raincoat)\b/, 'outer layer'],
  Dresses: [/\b(dress|jumpsuit)\b/, 'one-piece'],
  Shoes: [
    /\b(sneakers|trainers|heels|boots|loafers|sandals|slides|slippers|flip[ -]?flops|flats|pumps)\b/,
    'shoes',
  ],
  Bags: [/\b(tote|backpack|handbag|clutch)\b/, 'bag'],
  Accessories: [/\b(hoops|sunglasses|watch|hat|earrings|necklace|scarf|cap|belt)\b/, 'accessory'],
}
const shades =
  /^(black|charcoal|gr[ae]y|white|cream|beige|ecru|ivory|brown|tan|burgundy|red|pink|orange|yellow|gold|olive|green|mint|navy|blue|light blue|purple|lavender|silver)$/

function describe(p: Piece) {
  const [pattern, fallback] = terms[p.category]
  const term = p.name.toLowerCase().match(pattern)?.[0] ?? fallback
  const noun = /^t[ ‐‑-]?shirt$/.test(term) ? 'T-shirt' : term
  const color = p.color.trim().toLowerCase()
  const shade = shades.test(color) ? color : ''
  const fabric = knownFabric(p).trim().toLowerCase()
  return {
    noun,
    shade,
    label: shade ? shade + ' ' + noun : noun,
    buttons: p.buttonFront,
    cropped: /\bcrop(ped)?\b/i.test(p.name),
    delicate: fabric === 'suede' || fabric === 'silk' ? fabric : '',
    open: /^(sandals|slides|slippers|flip)/.test(term) || /\bopen[ -]?toed?\b/i.test(p.name),
  }
}

const headings: Record<Occasion, string> = {
  Everyday: 'Everyday ease',
  Weekend: 'Off the clock',
  Travel: 'On the move',
  Work: 'Clean lines',
  Evening: 'After dark',
  'Date night': 'Date night',
}

export function styleNotes(parts: Piece[], occasion: Occasion, weather?: Weather) {
  const at = (category: Category) => {
    const piece = parts.find((p) => p.category === category)
    return piece && describe(piece)
  }
  const top = at('Tops'),
    bottom = at('Bottoms'),
    layer = at('Outerwear')
  const dress = at('Dresses'),
    shoes = at('Shoes'),
    bag = at('Bags'),
    detail = at('Accessories')
  const base = dress ?? top
  const pieces = [layer, base, bottom, shoes, bag, detail].filter((p) => !!p)
  const [first, second] = pieces
  if (!first) return { title: 'A fresh start', story: 'Choose a piece you want to wear today.' }
  const [a, b] = [...new Set(pieces.map((p) => p.shade).filter(Boolean))]
  const capitalize = (word: string) => word[0].toUpperCase() + word.slice(1)
  const title = b ? capitalize(a) + ' and ' + b : a ? 'In ' + a : headings[occasion]
  // The same coat and boots can appear on every card when it rains. Name
  // what actually changes, using only the short, recognized garment terms.
  const pair = bottom ?? shoes
  let outfit = title
  if (base && pair) {
    const full = capitalize(base.label) + ' & ' + (pair.shade === base.shade ? pair.noun : pair.label)
    const short = capitalize(base.noun) + ' & ' + pair.label
    if (full.length <= 26) outfit = full
    else if (short.length <= 26) outfit = short
  }
  const note = (story: string, heading = title) => ({ title: heading, story })
  const wet = weather?.condition === 'Rainy' || weather?.condition === 'Snowy'

  if (wet) {
    const piece = pieces.find((p) => p.delicate)
    if (piece)
      return note(
        `Save the ${piece.label} for indoors today. Moisture can mark ${piece.delicate}.`,
        outfit,
      )
    if (shoes) {
      const surface = weather.condition === 'Snowy' ? 'snow' : 'wet pavement'
      if (shoes.open)
        return note(
          `Keep your ${shoes.label} for indoors. Choose closed shoes with grip for ${surface}.`,
          outfit,
        )
      const hazard = weather.condition === 'Snowy' ? 'slush' : 'puddles'
      if (dress?.noun === 'dress')
        return note(
          `Walk a few steps in your ${shoes.label} to check that the hem of your ${dress.label} clears ${hazard}.`,
          outfit,
        )
      if (bottom?.noun === 'jeans') {
        if (top?.buttons && top.noun === 'cardigan')
          return note(
            `Leave the last button of your ${top.label} open. Cuff your ${bottom.label} above the ${shoes.noun} to avoid ${hazard}.`,
            outfit,
          )
        const start = top
          ? `Wear your ${top.label} with the ${bottom.label}. Cuff the hems`
          : `Cuff your ${bottom.label}`
        return note(`${start} above your ${shoes.label} to avoid ${hazard}.`, outfit)
      }
      if (top && bottom)
        return note(
          `Pair the ${top.label} with your ${bottom.noun}. Check your ${shoes.label} for grip on ${surface}.`,
          outfit,
        )
      const anchor = base ?? bottom ?? layer ?? bag ?? detail
      if (anchor)
        return note(
          `Pair your ${anchor.label} with the ${shoes.label}. Check the soles for grip on ${surface}.`,
          outfit,
        )
    }
  }
  if (!second)
    return note(
      `Start with your ${first.label} and keep the rest of the palette simple.`,
      'One favorite',
    )
  if (layer && base) {
    if (weather && weather.temp < 12)
      return note(
        `Layer your ${layer.label} over the ${base.label} for extra warmth on the way out.`,
        outfit,
      )
    if (weather && weather.temp >= 25)
      return note(`Start with your ${base.label} and carry the ${layer.label} until it cools down.`)
    if (occasion === 'Travel')
      return note(`Wear your ${base.label} under the ${layer.label} so you can shed a layer in transit.`)
    if (layer.noun === 'blazer' && bottom?.noun === 'jeans')
      return note(
        `Wear the ${layer.label} over your ${base.label} to dress up the ${bottom.label}.`,
        'Polished denim',
      )
    if (['jacket', 'blazer', 'trench', 'trench coat', 'bomber', 'coat'].includes(layer.noun))
      return note(`Wear the ${layer.label} open to show your ${base.label} underneath.`)
  }

  if (bag && shoes && bag.shade && bag.shade === shoes.shade)
    return note(
      base
        ? `Wear your ${base.label} with the ${shoes.label}. Repeat the ${bag.shade} with your ${bag.noun}.`
        : `Pick up the ${bag.shade} of your ${shoes.noun} with the matching ${bag.noun}.`,
      base ? outfit : capitalize(bag.shade) + ' details',
    )
  if (dress && detail && ['hoops', 'earrings', 'necklace'].includes(detail.noun))
    return note(
      `Keep your ${dress.label} simple and let the ${detail.label} draw attention to your face.`,
      dress.shade && ['Evening', 'Date night'].includes(occasion)
        ? 'An evening in ' + dress.shade
        : title,
    )
  if (dress && shoes)
    return note(
      `Try your ${dress.label} with the ${shoes.label}. Check where the hem falls as you walk.`,
    )
  if (top && bottom) {
    if (shoes && shoes.shade && shoes.shade === top.shade && bottom.shade && bottom.shade !== top.shade)
      return note(
        `Wear the ${top.label} with your ${bottom.label}. Repeat the ${top.shade} in your ${shoes.noun}.`,
      )
    if (top.buttons && top.noun === 'cardigan')
      return note(
        `Try the ${top.label} with your ${bottom.label}, leaving the lowest button undone for movement.`,
      )
    if (top.noun === 'sweater' && !top.cropped && ['skirt', 'trousers'].includes(bottom.noun))
      return note(
        `Fold the hem of your ${top.label} under slightly to show the waist of your ${bottom.label}.`,
      )
    if (top.buttons && occasion !== 'Work' && ['shirt', 'blouse'].includes(top.noun))
      return note(`Wear your ${top.label} with the ${bottom.label}. Try leaving the top button undone.`)
    if (
      !top.cropped &&
      ['T-shirt', 'tee', 'shirt', 'blouse'].includes(top.noun) &&
      !['leggings', 'sweatpants'].includes(bottom.noun)
    )
      return note(
        occasion === 'Work'
          ? `Tuck your ${top.label} into the ${bottom.label} for a clean line at the waist.`
          : `Try a loose front tuck with the ${top.label} to show the waist of your ${bottom.label}.`,
        occasion === 'Work' && top.shade ? capitalize(top.shade) + ' at work' : title,
      )
  }
  if (bottom?.noun === 'jeans' && shoes) {
    if (shoes.noun === 'sneakers')
      return note(`Let the hems of your ${bottom.label} skim the tops of your ${shoes.label}.`)
    return note(`Give your ${bottom.label} a single cuff to show off the ${shoes.label}.`)
  }
  return note(`Pair the ${first.label} with your ${second.label} and keep the other details simple.`)
}
