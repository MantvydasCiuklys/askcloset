import test from 'node:test'
import assert from 'node:assert/strict'
import {
  assumedWeather,
  cityWeather,
  nearbyCity,
  seasonalWeather,
  staleWeather,
  weatherFor,
} from '../src/weatherStatus.ts'
import type { Weather } from '../src/stylist.ts'

const clock = Date.parse('2026-03-29T08:30:00+03:00')
const base: Weather = { city: 'Vilnius', temp: 3, condition: 'Rainy' }
const age = (hours: number) => staleWeather({ ...base, updated: clock - hours * 3600000 }, clock)

test('only the mild start of a new wardrobe counts as a guess', () => {
  const mild: Weather = { temp: 18, condition: 'Partly cloudy' }
  assert.equal(assumedWeather(mild), true)
  assert.equal(assumedWeather({ ...mild, updated: clock }), false)
  assert.equal(assumedWeather({ ...mild, city: 'Vilnius' }), false)
  assert.equal(assumedWeather({ ...mild, temp: 17 }), false)
})

test('the guess follows the season only where the clocks tell the hemisphere', () => {
  const zone = process.env.TZ
  const mild: Weather = { temp: 18, condition: 'Partly cloudy' }
  const at = (place: string, date: string, weather = mild) => {
    process.env.TZ = place
    return seasonalWeather(weather, new Date(date + 'T12:00:00Z'))
  }
  try {
    assert.equal(at('Europe/Vilnius', '2026-12-23').temp, 8)
    assert.equal(at('Europe/Vilnius', '2026-07-23').temp, 23)
    assert.equal(at('Australia/Sydney', '2026-12-23').temp, 21)
    assert.equal(at('Asia/Singapore', '2026-12-23').temp, 18)
    // A guess saved in winter moves on by summer. A choice never does.
    const winter = at('Europe/Vilnius', '2026-12-23')
    assert.equal(assumedWeather(winter), true)
    assert.equal(at('Europe/Vilnius', '2027-07-01', winter).temp, 23)
    const chosen = { ...mild, updated: clock }
    assert.equal(at('Europe/Vilnius', '2026-12-23', chosen), chosen)
  } finally {
    if (zone === undefined) delete process.env.TZ
    else process.env.TZ = zone
  }
})

test('a time zone suggests its city, and nothing when it names no place', () => {
  assert.equal(nearbyCity('Europe/Vilnius'), 'Vilnius')
  assert.equal(nearbyCity('America/Argentina/Buenos_Aires'), 'Buenos Aires')
  for (const zone of ['UTC', 'Etc/GMT+3', '']) assert.equal(nearbyCity(zone), '')
})

test('a city expires at an hour and reports elapsed time across the daylight saving change', () => {
  assert.equal(age(0), undefined)
  assert.equal(age(0.999), undefined)
  assert.equal(age(1), 'Last updated 1 hour ago')
  assert.equal(age(26.5), 'Last updated 26 hours ago')
  assert.equal(age(48), 'Last updated 2 days ago')
  assert.equal(age(366 * 24), 'Last updated over a year ago')
  assert.equal(
    staleWeather({ ...base, updated: Date.parse('2026-03-28T08:30:00+02:00') }, clock),
    'Last updated 23 hours ago',
  )
})

test('manual readings have no age and uncertain timestamps never look fresh', () => {
  assert.equal(staleWeather({ temp: 12, condition: 'Cloudy' }, clock), undefined)
  assert.equal(staleWeather({ ...base, city: '  ', updated: 1 }, clock), undefined)
  for (const updated of [undefined, 0, NaN, -1000, Infinity, clock + 1_000_000])
    assert.equal(staleWeather({ ...base, updated }, clock), 'Update time unknown')
})

test('city lookups use only the city name and return only display data and retrieval time', async () => {
  const start = Date.now()
  const report = await cityWeather(' San    José ', async (name) => {
    assert.equal(name, 'San José')
    return { ...base, city: ' San José ', updated: 123, lat: 1, lon: 2, extra: 'omit' }
  })
  assert.ok(report)
  assert.ok(report.updated >= start && report.updated <= Date.now())
  assert.deepEqual(report, { city: 'San José', temp: 3, condition: 'Rainy', updated: report.updated })
})

test('a malformed or failed refresh cannot overwrite the last usable reading', async () => {
  for (const result of [
    null,
    {},
    { ...base, temp: null },
    { ...base, temp: 999 },
    { ...base, condition: 'Stormy' },
    { ...base, city: ' ' },
    { ...base, city: ['Vilnius'] },
  ])
    assert.equal(await cityWeather('Vilnius', async () => result as Weather), undefined)
  assert.equal(
    await cityWeather('Vilnius', async () => {
      throw new Error('private details')
    }),
    undefined,
  )
})

test('a day in another season is styled for its usual weather', () => {
  const zone = process.env.TZ
  const today = new Date('2026-12-23T12:00:00Z')
  const on = (date: string) => weatherFor(new Date(date + 'T12:00:00Z'), base, today)
  try {
    process.env.TZ = 'Europe/Vilnius'
    assert.deepEqual(on('2027-07-10'), { temp: 23, condition: 'Partly cloudy' })
    // The same season, a day the forecast can reach and the past keep the real setting.
    for (const date of ['2027-02-10', '2027-01-02', '2026-07-10']) assert.equal(on(date), base)
    process.env.TZ = 'Asia/Singapore'
    assert.equal(on('2027-07-10'), base)
  } finally {
    if (zone === undefined) delete process.env.TZ
    else process.env.TZ = zone
  }
})
