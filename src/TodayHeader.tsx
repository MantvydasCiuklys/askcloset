import React, { useEffect, useState } from 'react'
import { AppState, Platform, View, useWindowDimensions } from 'react-native'
import { Check, ChevronDown, ChevronRight, WashingMachine } from 'lucide-react-native'
import { Collage } from './Outfit'
import { type Data, type Look, type Weather, keyFor, isPersonal, localDate, partOf } from './stylist'
import { wearOf, wasWorn } from './wear'
import { weatherAt } from './service'
import { Sky, Stars, T, Tap, accent, lilac, muted, row, spread, tile } from './ui'

// Refresh when returning to the app or crossing a calendar boundary. Avoid
// polling an idle browser and avoid treating every day as exactly 24 hours.
export function useClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const update = () => {
      clearTimeout(timer)
      if (Platform.OS === 'web' && document.hidden) return
      const time = new Date()
      setNow(time)
      const next = new Date(time)
      next.setMinutes(Math.floor(time.getMinutes() / 15) * 15 + 15, 0, 50)
      timer = setTimeout(update, Math.max(1000, next.getTime() - time.getTime()))
    }
    update()
    if (Platform.OS === 'web') {
      document.addEventListener('visibilitychange', update)
      return () => {
        clearTimeout(timer)
        document.removeEventListener('visibilitychange', update)
      }
    }
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') update()
      else clearTimeout(timer)
    })
    return () => {
      clearTimeout(timer)
      sub.remove()
    }
  }, [])
  return now
}

// Keep the result tied to the exact weather selection that requested it.
// The app can defer applying it until a sheet or an undo prompt is closed.
export function useWeatherUpdate(weather: Weather, now: Date, enabled: boolean) {
  const [result, set] = useState<{ original: Weather; updated?: Weather }>()
  useEffect(() => {
    if (!enabled || !weather.city || now.getTime() - (weather.updated ?? 0) < 3600000) return
    let cancelled = false
    weatherAt(weather.city)
      .then((updated) => {
        if (!cancelled) set({ original: weather, updated })
      })
      .catch(() => {
        if (!cancelled) set({ original: weather })
      })
    return () => {
      cancelled = true
    }
  }, [weather, now, enabled])
  return result?.original === weather ? result : undefined
}

type Props = {
  data: Data
  shown?: Look
  now: Date
  stale: boolean
  changeWeather: () => void
  samples: boolean
  view: (look: Look) => void
  wear: (look: Look) => void
}
export function TodayHeader({ data, shown, now, stale, changeWeather, samples, view, wear }: Props) {
  const { width: w } = useWindowDimensions()
  const small = w < 600
  const hour = now.getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const day = localDate(now)
  const planned = data.plan[day]
  const parts = planned ? partOf(data.items, planned) : []
  const relevant =
    planned &&
    (!shown || keyFor(planned) !== keyFor(shown)) &&
    !!parts.length &&
    parts.length === planned.ids.length &&
    parts.every((p) => isPersonal(p) !== samples)
  const laundry = parts.some((p) => p.laundry)
  const logged = planned && wasWorn(data, wearOf(planned, day))
  return (
    <>
      <View style={[spread, { marginBottom: small ? 12 : 22, gap: 6 }]}>
        <View style={[row, { gap: small ? 5 : 12, flexShrink: 1 }]}>
          <T
            f="h"
            size={small ? (w < 380 ? 22 : 25) : w < 960 ? 36 : 43}
            lines={2}
            style={{ flexShrink: 1 }}
          >
            {greeting}
            {data.name ? ', ' + data.name : ''}
          </T>
          <Stars size={small ? 23 : 39} />
        </View>
        <Tap label="Change weather" on={changeWeather} style={{ alignItems: 'flex-end', gap: 2 }}>
          <View style={[row, { gap: small ? 6 : 11 }]}>
            <Sky weather={data.weather} size={small ? 29 : 38} />
            <T size={small ? 16 : 19} f="s">
              {data.weather.temp}°C
            </T>
            {!small && (
              <>
                <View
                  style={{ height: 19, width: 1, backgroundColor: '#dbdade', marginHorizontal: 3 }}
                />
                <T color="#57575c" size={15}>
                  {data.weather.condition}
                </T>
              </>
            )}
            <ChevronDown size={16} color={muted} />
          </View>
          {(stale || !!data.weather.city) && (
            <T color={muted} size={13} lines={1} style={{ maxWidth: small ? 112 : 215 }}>
              {stale ? 'Last update' : data.weather.city}
            </T>
          )}
        </Tap>
      </View>
      {relevant && (
        <View
          style={[
            row,
            {
              gap: 8,
              backgroundColor: logged ? '#ebf5f0' : laundry ? tile : lilac,
              padding: 10,
              borderRadius: 17,
              marginBottom: 15,
            },
          ]}
        >
          <Tap label="View today’s plan" on={() => view(planned)} style={[row, { flex: 1, gap: 12 }]}>
            <Collage
              items={parts}
              style={{ width: small ? 50 : 76, height: small ? 53 : 66, borderRadius: 11 }}
              portrait={small}
            />
            <View style={{ flex: 1, gap: 4 }}>
              <View style={[row, { gap: 5 }]}>
                {logged ? (
                  <Check color="#136548" size={15} />
                ) : laundry ? (
                  <WashingMachine size={15} color={muted} />
                ) : null}
                <T
                  f="s"
                  color={logged ? '#136548' : laundry ? muted : accent}
                  size={13}
                  style={{ flexShrink: 1 }}
                >
                  {logged ? 'Worn today' : laundry ? 'Plan needs a swap' : 'Planned for today'}
                </T>
              </View>
              <T f="s" size={small ? 15 : 17} lines={1}>
                {planned.title}
              </T>
            </View>
            <ChevronRight size={17} color={muted} />
          </Tap>
          {!samples && !laundry && !logged && (
            <Tap
              label="Wear today’s plan"
              on={() => wear(planned)}
              style={{ paddingHorizontal: 10, minHeight: 42, justifyContent: 'center' }}
            >
              <T f="s" size={14} color={accent}>
                {small ? 'Wear' : 'Wear today'}
              </T>
            </Tap>
          )}
        </View>
      )}
    </>
  )
}
