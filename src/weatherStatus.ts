import { conditions, type Weather } from './stylist.ts'

export type WeatherUpdate =
  | { status: 'loading'; updated?: never }
  | { status: 'failed'; updated?: never; retry: () => Promise<Weather | undefined> }
  | { status: 'ready'; updated: Weather }

const hour = 60 * 60 * 1000

export function cityName(name = '') {
  return name.trim().replace(/\s+/g, ' ')
}

// A new wardrobe starts with mild weather so that it can suggest outfits.
// Never show that guess as the weather outside.
export const assumedWeather = ({ city, updated, temp, condition }: Weather) =>
  !city?.trim() && !updated && condition === 'Partly cloudy' && mildTemperatures.includes(temp)

// A mild day for each month in the north, January first. Kept above the point
// where advice insists on a winter coat, since this is only a guess.
const mildTemperatures = [8, 9, 11, 14, 18, 21, 23, 23, 19, 15, 11, 8]

// Places that change their clocks do so in summer, which tells the hemisphere
// without asking for a location. Anywhere else keeps the usual mild day.
export function seasonalWeather(weather: Weather, now = new Date()): Weather {
  if (!assumedWeather(weather)) return weather
  const temp = usualTemperature(now) ?? 18
  return temp === weather.temp ? weather : { ...weather, temp }
}

function usualTemperature(date: Date) {
  const ahead = (month: number) => -new Date(date.getFullYear(), month, 1).getTimezoneOffset()
  const north = ahead(6) - ahead(0)
  if (north) return mildTemperatures[(date.getMonth() + (north > 0 ? 0 : 6)) % 12]
}

// Today's weather says little about a day in another season. A summer wedding
// planned in winter gets a usual summer day instead.
export function weatherFor(day: Date, weather: Weather, now = new Date()): Weather {
  const then = usualTemperature(day)
  const usual = usualTemperature(now)
  const soon = day.getTime() - now.getTime() < 14 * 24 * hour
  if (soon || then === undefined || usual === undefined || Math.abs(then - usual) < 5) return weather
  return { temp: then, condition: 'Partly cloudy' }
}

// Time zones are named after a large city nearby. It is only a first guess for
// the city field, and nothing is looked up until the person asks.
export function nearbyCity(zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '') {
  const [region, ...places] = zone.split('/')
  return /^(Europe|America|Asia|Africa|Australia|Pacific|Atlantic|Indian)$/.test(region)
    ? (places.at(-1) ?? '').replaceAll('_', ' ')
    : ''
}

// Fresh readings and manual choices have no expiry message. Use elapsed
// time, including on days when the local time zone changes its offset.
export function staleWeather(weather: Weather, now: number) {
  if (!weather.city?.trim()) return
  const { updated } = weather
  if (!updated || !Number.isFinite(updated) || updated < 0 || updated > now + 5 * 60000)
    return 'Update time unknown'
  const hours = Math.floor((now - updated) / hour)
  if (hours < 1) return
  if (hours === 1) return 'Last updated 1 hour ago'
  if (hours < 48) return 'Last updated ' + hours + ' hours ago'
  const days = Math.floor(hours / 24)
  return days > 365 ? 'Last updated over a year ago' : 'Last updated ' + days + ' days ago'
}

// A city update needs only these three public forecast fields and our local
// retrieval time. Don't retain provider metadata, coordinates or raw errors.
export async function cityWeather(name: string, lookup: (city: string) => Promise<Weather>) {
  try {
    const report = await lookup(cityName(name))
    const city = typeof report.city === 'string' && cityName(report.city)
    const { temp, condition } = report
    if (
      !city ||
      city.length > 100 ||
      !Number.isFinite(temp) ||
      temp < -70 ||
      temp > 60 ||
      !conditions.includes(condition)
    )
      return
    return { city, temp, condition, updated: Date.now() }
  } catch {
    return
  }
}
