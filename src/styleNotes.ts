import { withEnglishName } from './foreignWords.ts'
import { knownFabric } from './fabric.ts'
import { heavyInHeat, highHeels, isBoot, openShoes, warmCoat } from './dailyRanking.ts'
import type { Category, Occasion, Piece, Weather } from './stylist.ts'

// Use the garment terms we recognize. Free-form names can include notes,
// brand names or an entire receipt. Never copy them into the stylist's voice.
const terms: Record<Category, [RegExp, string]> = {
  Tops: [
    /\b(t[ ‐‑-]?shirt|tee|tank top|crop top|polo shirt|shirt|turtleneck|camisole|bodysuit|sweater|jumper|cardigan|hoodie|blouse|sweatshirt)\b/,
    'top',
  ],
  Bottoms: [/\b(jeans|trousers|pants|chinos|shorts|leggings|skirt|sweatpants|joggers)\b/, 'bottoms'],
  Outerwear: [
    /\b(blazer|trench coat|trench|bomber|jacket|coat|parka|raincoat|peacoat|overcoat|puffer|shell|windbreaker|anorak|vest|waistcoat|overshirt|fleece)\b/,
    'outer layer',
  ],
  Dresses: [/\b(dress|jumpsuit|romper)\b/, 'one-piece'],
  Shoes: [
    /\b(sneakers|trainers|heels|boots|booties|loafers|brogues|mules|espadrilles|moccasins|wedges|sandals|slides|slippers|flip[ -]?flops|flats|pumps|stilettos|wellies)\b/,
    'shoes',
  ],
  Bags: [/\b(tote|backpack|handbag|clutch)\b/, 'bag'],
  Accessories: [/\b(hoops|sunglasses|watch|hat|earrings|necklace|scarf|cap|belt)\b/, 'accessory'],
}
const shades =
  /^(black|charcoal|gr[ae]y|white|cream|beige|ecru|ivory|brown|tan|burgundy|red|pink|orange|yellow|gold|olive|green|mint|navy|blue|light blue|purple|lavender|silver)$/

function describe(original: Piece) {
  const p = withEnglishName(original)
  const [pattern, fallback] = terms[p.category]
  const term = p.name.toLowerCase().match(pattern)?.[0] ?? fallback
  const heeled = p.category === 'Shoes' && highHeels.test(p.name)
  const noun = /^t[ ‐‑-]?shirt$/.test(term)
    ? 'T-shirt'
    : heeled && term === 'boots'
      ? 'heeled boots'
      : term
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
    leather: fabric === 'leather',
    open: p.category === 'Shoes' && openShoes.test(p.name),
    heeled,
    winter: warmCoat(p),
    piece: p,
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

const knitted = /^(sweater|jumper|cardigan|hoodie|sweatshirt|turtleneck|fleece)$/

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
    else outfit = capitalize(base.noun) + ' & ' + pair.noun
  }
  // Worn can reconstruct an outfit without the original forecast. Start
  // with the same garment pair so a change of weather keeps it recognizable.
  const note = (story: string, heading = outfit) => ({ title: heading, story })
  const snow = weather?.condition === 'Snowy'
  const wet = weather?.condition === 'Rainy' || snow
  const delicate = wet && pieces.find((p) => p.delicate)
  // A sparse wardrobe may have only an indoor outfit. Flag that before
  // offering styling details, even when the user explicitly kept a piece.
  if (weather && (snow || weather.temp <= 0 || (weather.temp < 7 && !layer?.winter))) {
    const outside = snow ? 'snow' : wet ? 'cold rain' : 'the cold'
    const chillyRain = !snow && wet && weather.temp > 0 && layer && base
    let warmth: string
    if (!layer)
      warmth = `For ${outside}, add a warm outer layer${base ? ' over your ' + base.noun : ''}.`
    else if (layer.winter)
      warmth = `Check how warm the ${layer.noun} feels${base ? ' over your ' + base.noun : ''} in ${outside}.`
    else if (chillyRain)
      warmth = `Add a warm layer to your ${base.noun}${bottom ? ' and ' + bottom.noun : ''}.`
    else warmth = `Your ${layer.noun} may be too light for ${outside}. Add a warm layer.`
    if (shoes?.open || shoes?.heeled) return note(`${warmth} Keep your ${shoes.noun} indoors.`)
    if (delicate)
      return note(`${warmth} Keep the ${delicate.noun} dry. Water can mark ${delicate.delicate}.`)
    if (bottom?.noun === 'shorts') return note(`${warmth} Cover your legs before heading out.`)
    const bare = dress?.noun === 'dress' || bottom?.noun === 'skirt'
    if (bare && !wet) return note(`${warmth} Wear warm tights with your ${dress?.noun ?? 'skirt'}.`)
    if (wet && layer?.leather) return note(`${warmth} Check the leather care label before going out.`)
    if (wet && shoes) {
      const grip = `Test your ${shoes.noun} for grip${chillyRain ? ' on wet pavement' : ''}.`
      return note(`${warmth} ${grip}${shoes.leather ? ' Air-dry wet leather.' : ''}`)
    }
    return note(warmth)
  }

  if (weather && weather.temp >= 32) {
    const heavy = pieces.find((p) => heavyInHeat(p.piece) || (!wet && isBoot(p.piece)))
    if (heavy)
      return note(
        `Your ${heavy.label} may feel too warm. Pick a lighter option for the hottest hours if you can.`,
      )
    if (!wet && layer)
      return note(`Keep your ${layer.label} off outdoors. Save it for air-conditioned spaces.`)
    if (!wet && base && bottom?.noun === 'jeans')
      return note(
        `Check that your ${bottom.label} feel light enough for the heat. Wear your ${base.noun} loose.`,
      )
  }

  if (wet) {
    if (shoes?.open || shoes?.heeled)
      return note(`Keep your ${shoes.label} indoors. Choose shoes with grip for wet pavement.`)
    if (delicate)
      return note(
        `Save the ${delicate.label} for indoors today. Moisture can mark ${delicate.delicate}.`,
      )
    if (layer?.leather)
      return note(
        `Check the care label before wearing your leather ${layer.noun} in rain. Watch for slick spots on wet pavement.`,
      )
    if (shoes) {
      if (shoes.leather) {
        const pairing = top && bottom ? `Try the ${top.noun} with ${bottom.noun}. ` : ''
        return note(`${pairing}Check your ${shoes.label} for grip on wet pavement. Air-dry wet leather.`)
      }
      if (layer && weather.temp >= 25)
        return note(
          `Carry your ${layer.noun} between showers. Check your ${shoes.label} for grip on wet pavement.`,
        )
      if (dress?.noun === 'dress')
        return note(
          `Walk a few steps in your ${shoes.label} to check that the hem of your ${dress.label} clears puddles.`,
        )
      if (bottom?.noun === 'jeans') {
        if (top?.buttons && top.noun === 'cardigan')
          return note(
            `Leave the last button of your ${top.label} open. Cuff your ${bottom.label} above the ${shoes.noun} to avoid puddles.`,
          )
        const start = top
          ? `Wear your ${top.label} with the ${bottom.noun}. Cuff the hems`
          : `Cuff your ${bottom.label}`
        return note(`${start} above your ${shoes.label} to avoid puddles.`)
      }
      if (top && bottom)
        return note(
          `Pair the ${top.label} with your ${bottom.noun}. Check your ${shoes.label} for grip on wet pavement.`,
        )
      const anchor = base ?? bottom ?? layer ?? bag ?? detail
      if (anchor)
        return note(
          `Pair your ${anchor.label} with the ${shoes.label}. Check the soles for grip on wet pavement.`,
        )
    }
  }
  if (!second)
    return note(
      `Start with your ${first.label} and keep the rest of the palette simple.`,
      'One favorite',
    )
  if (layer && base) {
    if (weather && weather.temp < 12) {
      // Most looks of a winter need this note. Say what would help this one.
      const bare = base.noun === 'dress' || bottom?.noun === 'skirt'
      const knit = knitted.test(base.noun)
      const extra = bare
        ? 'Warm tights help on the way.'
        : knit
          ? 'Add a scarf if you’ll be out for long.'
          : `Wear a thin layer under the ${base.noun} if you get cold.`
      return note(`Layer your ${layer.label} over the ${base.label}. ${extra}`)
    }
    if (weather && weather.temp >= 25)
      return note(`Start with your ${base.label} and carry the ${layer.label} until it cools down.`)
    if (occasion === 'Travel')
      return note(`Wear your ${base.label} under the ${layer.label} so you can shed a layer in transit.`)
    if (layer.noun === 'blazer' && bottom?.noun === 'jeans')
      return note(
        `Wear the ${layer.label} over your ${base.label} to dress up the ${bottom.label}.`,
        'Polished denim',
      )
    if (
      ['jacket', 'blazer', 'trench', 'trench coat', 'bomber', 'coat', 'overcoat', 'peacoat'].includes(
        layer.noun,
      )
    )
      return note(`Wear the ${layer.label} open to show your ${base.label} underneath.`)
  }

  // Without a jacket, staying warm matters more than how the shirt is tucked.
  if (weather && weather.temp < 12 && base && !layer) {
    if (!knitted.test(base.noun))
      return note(`Add a jacket or a warm knit over your ${base.label} at ${weather.temp}°C.`)
  }

  if (occasion === 'Travel' && shoes)
    return note(
      shoes.heeled
        ? `Save the ${shoes.label} for arrival if you’ll be walking far.`
        : `Take a short walk in your ${shoes.label} before the trip. Check for rubbing at the heel.`,
    )
  const tuckable =
    top &&
    bottom &&
    !top.cropped &&
    ['T-shirt', 'tee', 'shirt', 'blouse'].includes(top.noun) &&
    !['leggings', 'sweatpants', 'joggers'].includes(bottom.noun)
  if (tuckable && occasion === 'Work')
    return note(
      `Tuck your ${top.label} into the ${bottom.label} for a clean line at the waist.`,
      top.shade ? capitalize(top.shade) + ' at work' : title,
    )
  if (tuckable && occasion === 'Date night')
    return note(
      `Try a loose front tuck with the ${top.label}. Let the sides drape over your ${bottom.noun}.`,
    )
  if (occasion === 'Weekend' && bottom?.noun === 'jeans' && shoes?.noun === 'sneakers')
    return note(`Let the hems of your ${bottom.label} skim the tops of your ${shoes.label}.`)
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
        occasion === 'Evening' && tuckable
          ? `Tuck in your ${top.label} for evening. Repeat the ${top.shade} in your ${shoes.noun}.`
          : `Wear the ${top.label} with your ${bottom.label}. Repeat the ${top.shade} in your ${shoes.noun}.`,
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
    if (tuckable && occasion === 'Evening')
      return note(`Tuck in the ${top.label} and smooth any folds at the waist of your ${bottom.noun}.`)
    if (tuckable && occasion === 'Weekend')
      return note(`Try wearing your ${top.label} untucked over the ${bottom.label} for a relaxed fit.`)
    if (tuckable)
      return note(
        `Try a loose front tuck with the ${top.label} to show the waist of your ${bottom.label}.`,
      )
  }
  if (bottom?.noun === 'jeans' && shoes) {
    if (shoes.noun === 'sneakers')
      return note(`Let the hems of your ${bottom.label} skim the tops of your ${shoes.label}.`)
    return note(`Give your ${bottom.label} a single cuff to show off the ${shoes.label}.`)
  }
  return note(`Pair the ${first.label} with your ${second.label} and keep the other details simple.`)
}
