import { heavyInHeat, isWinterBoot, openShoes, warmCoat } from './dailyRanking.ts'
import { knownFabric } from './fabric.ts'
import type { Data, Piece } from './stylist.ts'
import { offset } from './planDates.ts'
import { seasonalWeather } from './weatherStatus.ts'

// Worn indoors or for sport, so the weather outside says little about them.
const allYear = /\b(?:slippers?|gym|sports?|running|cycling|training|yoga|pajamas?|sleep|swim\w*)\b/i
const summer =
  /\b(?:shorts|sundress|summer|sleeveless|tank top|crop top|espadrilles?|(?:straw|sun) ?hat|bikini)\b/i

function seasonOf(p: Piece) {
  if (allYear.test(p.name)) return
  if (summer.test(p.name) || (p.category === 'Shoes' && openShoes.test(p.name))) return 'summer'
  if (!p.materialEstimated && p.category !== 'Bags' && /\blinen\b/i.test(p.name + ' ' + knownFabric(p)))
    return 'summer'
  const accessory = /\b(?:beanie|mittens|gloves|earmuffs)\b/i.test(p.name)
  const wool = p.category !== 'Shoes' && /\b(?:chunky|thick|wool|cashmere)\b/i.test(p.name)
  if (warmCoat(p) || isWinterBoot(p) || accessory || (wool && heavyInHeat(p))) return 'winter'
}

type Closet = Pick<Data, 'plan' | 'worn'>

// Which clothes to put away now, or to take out again. The month decides, since
// one cold day in May is no reason to bring back a parka. Clothes that are planned
// or were just worn are clearly in use.
export function forSeason(items: Piece[], returning: boolean, data: Closet, today: string, now?: Date) {
  const { temp } = seasonalWeather({ temp: 18, condition: 'Partly cloudy' }, now)
  if (returning) {
    const season = temp >= 18 ? 'summer' : temp <= 11 ? 'winter' : undefined
    return season ? items.filter((p) => p.stored && seasonOf(p) === season) : []
  }
  const season = temp >= 21 ? 'winter' : temp <= 9 ? 'summer' : undefined
  if (!season) return []
  const since = offset(today, -14)
  const inUse = new Set([
    ...Object.entries(data.plan).flatMap(([date, look]) => (date >= today ? look.ids : [])),
    ...(data.worn ?? []).flatMap((entry) => (entry.date >= since ? entry.ids : [])),
  ])
  return items.filter((p) => !p.stored && !inUse.has(p.id) && seasonOf(p) === season)
}
