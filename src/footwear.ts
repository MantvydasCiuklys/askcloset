import type { Piece } from './stylist.ts'

const boots = /\b(?:(?:snow|rain|winter)?boots?|booties|wellies|wellingtons?)\b/i
const winterBoots = /\b(?:snow|winter|insulated)[ ‐‑–—-]?boots?\b/i
const rainBoots = /\b(?:(?:rain|rubber)[ ‐‑–—-]?boots?|wellies|wellingtons?)\b/i
export const openShoes = /\b(?:sandals?|slippers?|slides?|flip[ -]?flops?|open[ -]?toed?)\b/i
export const highHeels = /\b(?:heels?|heeled|stilettos?|pumps)\b/i
export const isWinterBoot = (p: Piece) => p.category === 'Shoes' && winterBoots.test(p.name)
export const isRainBoot = (p: Piece) => p.category === 'Shoes' && rainBoots.test(p.name)
export const isBoot = (p: Piece) =>
  p.category === 'Shoes' && (boots.test(p.name) || isWinterBoot(p) || isRainBoot(p))

// These names indicate a shopper's intended use. An illustration, material
// estimate or similar color cannot establish traction, support or warmth.
function purpose(p: Piece) {
  if (isWinterBoot(p)) return 'snow'
  if (isRainBoot(p) || /\bwater[ -]?proof\b/i.test(p.name)) return 'rain'
  if (/\b(?:hiking|trekking|trail)\b/i.test(p.name)) return 'trail'
  if (/\b(?:running|jogging)\b/i.test(p.name)) return 'running'
  return undefined
}

function heel(p: Piece) {
  if (/\b(?:flat|no[ -]heels?|heel[ -]?less)\b/i.test(p.name)) return 'flat'
  if (/\b(?:low|kitten)[ ‐‑–—-]heel(?:s|ed)?\b/i.test(p.name)) return 'low'
  if (highHeels.test(p.name)) return 'raised'
}

export function shoeDifference(a: Piece, b: Piece) {
  if (a.category !== 'Shoes' || b.category !== 'Shoes') return
  const first = purpose(a)
  const second = purpose(b)
  if (first !== second) {
    if (first === 'snow' || second === 'snow') return 'winter use'
    if (first === 'rain' || second === 'rain') return 'rain protection'
    return 'activity'
  }
  const left = heel(a)
  const right = heel(b)
  if (left !== right && (left === 'raised' || right === 'raised' || (left && right)))
    return 'heel height'
}

export function shoeCheck(difference: string | undefined) {
  switch (difference) {
    case 'winter use':
      return 'For snow, check the insulation and grip on both pairs.'
    case 'rain protection':
      return 'For wet days, check water resistance and sole grip on both pairs.'
    case 'activity':
      return 'Compare the support and tread for the activity you have in mind.'
    case 'heel height':
      return 'Compare heel height and how far you can walk comfortably in each pair.'
  }
}
