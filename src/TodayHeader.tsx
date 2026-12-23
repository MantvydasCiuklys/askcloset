import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { AppState, Platform, Pressable, Text, View, useWindowDimensions } from 'react-native'
import {
  Check,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  StickyNote,
  WashingMachine,
} from 'lucide-react-native'
import { Collage } from './Outfit'
import { type Data, type Look, type Weather, keyFor, isPersonal, localDate, partOf } from './stylist'
import { compactWears, laundryNote, wornLook } from './wear'
import { offset } from './planDates'
import { weatherAt } from './service'
import { assumedWeather, cityWeather, staleWeather, type WeatherUpdate } from './weatherStatus'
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
  const [result, set] = useState<{ original: Weather; update: WeatherUpdate }>()
  const pending = useRef<Promise<Weather | undefined> | undefined>(undefined)
  const buffered = enabled && result?.original === weather ? result.update : undefined
  // An editor can stay open overnight. Reuse an outstanding reading only
  // while it is still fresh, even if the user dismisses the sheet on return.
  const at = Date.now()
  const latest = buffered?.updated && staleWeather(buffered.updated, at) ? undefined : buffered
  const due = !latest?.updated && !!staleWeather(weather, at)

  useLayoutEffect(
    () => () => {
      pending.current = undefined
    },
    [weather, enabled],
  )

  const refresh = useCallback(
    function retry(): Promise<Weather | undefined> {
      if (!enabled || !weather.city) return Promise.resolve(undefined)
      if (pending.current) return pending.current
      const request = cityWeather(weather.city, weatherAt)
      pending.current = request
      set({ original: weather, update: { status: 'loading' } })
      request.then((updated) => {
        if (pending.current !== request) return
        pending.current = undefined
        set({
          original: weather,
          update: updated ? { status: 'ready', updated } : { status: 'failed', retry },
        })
      })
      return request
    },
    [weather, enabled],
  )

  useEffect(() => {
    if (due && enabled) void refresh()
  }, [now, refresh, enabled, due])

  return latest
}

function WeatherTrigger({
  ref,
  weather,
  update,
  change,
  compact,
}: {
  ref: React.Ref<View>
  weather: Weather
  update?: WeatherUpdate
  change: () => void
  compact: boolean
}) {
  const id = useId()
  const { width, fontScale } = useWindowDimensions()
  const tiny = width / fontScale < 360
  const [hovered, setHovered] = useState(false)
  const location = weather.city?.trim()
  const assumed = assumedWeather(weather)
  const reading = [
    assumed && 'Weather not set. Styling for the season',
    location,
    weather.condition,
    weather.temp + ' degrees Celsius',
    staleWeather(weather, Date.now()),
    update?.status === 'failed'
      ? 'Couldn’t refresh weather'
      : update?.status === 'loading'
        ? 'Refreshing weather'
        : '',
  ]
    .filter(Boolean)
    .join('. ')
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel="Change weather"
      {...(Platform.OS === 'web'
        ? { 'aria-describedby': id }
        : { accessibilityValue: { text: reading } })}
      onPress={change}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => ({
        justifyContent: 'center',
        alignItems: 'flex-end',
        minHeight: 44,
        gap: 2,
        opacity: pressed ? 0.6 : hovered ? 0.78 : 1,
      })}
    >
      {Platform.OS === 'web' && (
        <Text
          nativeID={id}
          style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 }}
        >
          {reading}
        </Text>
      )}
      <View style={[row, { gap: tiny ? 4 : compact ? 6 : 11 }]}>
        <Sky weather={weather} size={tiny ? 24 : compact ? 29 : 38} />
        <T size={assumed ? (compact ? 14 : 16) : tiny ? 15 : compact ? 16 : 19} f="s">
          {assumed ? 'Set weather' : weather.temp + '°C'}
        </T>
        {!compact && !assumed && (
          <>
            <View style={{ height: 19, width: 1, backgroundColor: '#dbdade', marginHorizontal: 3 }} />
            <T color="#57575c" size={15}>
              {weather.condition}
            </T>
          </>
        )}
        <ChevronDown size={tiny ? 14 : 16} color={muted} />
      </View>
      {(location || compact || assumed) && (
        <T color={muted} size={13} lines={1} style={{ maxWidth: tiny ? 103 : compact ? 124 : 233 }}>
          {assumed ? 'Styling for ' + weather.temp + '°C' : location || weather.condition}
        </T>
      )}
    </Pressable>
  )
}

function WeatherNotice({
  reading,
  update,
  trigger,
}: {
  reading: string
  update: WeatherUpdate
  trigger: React.RefObject<View | null>
}) {
  const failed = update.status === 'failed'
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        row,
        {
          backgroundColor: failed ? '#fff5e4' : tile,
          gap: 10,
          borderRadius: 14,
          paddingLeft: 13,
          paddingRight: 6,
          paddingVertical: 5,
          minHeight: 54,
        },
      ]}
    >
      <View style={{ flexGrow: 1, flexShrink: 1, gap: 2 }}>
        <T size={14} f="s" color={failed ? '#714712' : muted}>
          {failed
            ? 'Couldn’t refresh weather'
            : update.status === 'loading'
              ? 'Refreshing weather…'
              : 'New weather available'}
        </T>
        <T size={13} color={failed ? '#79531f' : muted}>
          {reading}
        </T>
      </View>
      {update.status === 'failed' && (
        <Tap
          label="Retry weather update"
          on={() => {
            // Retry disappears immediately. Keep keyboard focus in Weather.
            if (Platform.OS === 'web') trigger.current?.focus()
            void update.retry()
          }}
          style={[
            row,
            { minHeight: 44, paddingHorizontal: 10, gap: 6, borderRadius: 12, backgroundColor: 'white' },
          ]}
        >
          <RefreshCw size={15} color={accent} />
          <T f="s" color={accent} size={14}>
            Retry
          </T>
        </Tap>
      )}
    </View>
  )
}

// In the evening there is still time to wash or swap something for the morning.
function Tomorrow({ data, look, note, on }: { data: Data; look: Look; note?: string; on: () => void }) {
  const pieces = partOf(data.items, look)
  const wash = laundryNote(pieces)
  return (
    <Tap
      label={['View tomorrow’s plan', look.title, note, wash].filter(Boolean).join(', ')}
      on={on}
      style={[row, { gap: 12, backgroundColor: tile, padding: 10, borderRadius: 17, marginBottom: 15 }]}
    >
      <Collage items={pieces} style={{ width: 66, height: 53, borderRadius: 11 }} />
      <View style={{ flex: 1, gap: 4 }}>
        <T f="s" color={accent} size={13} lines={1}>
          {note ? 'Tomorrow · ' + note : 'Tomorrow'}
        </T>
        <T f="s" size={15} lines={1}>
          {look.title}
        </T>
        {!!wash && (
          <View style={[row, { gap: 5 }]}>
            <WashingMachine size={14} color={accent} />
            <T f="m" size={13} color={accent} lines={1} style={{ flexShrink: 1 }}>
              {wash}
            </T>
          </View>
        )}
      </View>
      <ChevronRight size={17} color={muted} />
    </Tap>
  )
}

type Props = {
  data: Data
  shown?: Look
  now: Date
  weatherUpdate?: WeatherUpdate
  changeWeather: () => void
  samples: boolean
  view: (look: Look, day: string) => void
  viewWorn: (look: Look) => void
  wear: (look: Look) => void
}
export function TodayHeader({
  data,
  shown,
  now,
  weatherUpdate,
  changeWeather,
  samples,
  view,
  viewWorn,
  wear,
}: Props) {
  const { width: w, height, fontScale } = useWindowDimensions()
  const trigger = useRef<View>(null)
  const reading = staleWeather(data.weather, Date.now())
  const notice =
    reading && weatherUpdate ? (
      <WeatherNotice reading={reading} update={weatherUpdate} trigger={trigger} />
    ) : null
  const available = w / fontScale
  const short = height < 500 && available >= 640 && available < 1020
  const wide = available >= 1020 || short
  const stack = available < 280
  const small = w < 600
  const compact = small || short
  const tight = available < 380 || (short && available < 700)
  const greetingSize = compact
    ? tight
      ? 22
      : 25
    : available < 960 || (notice && available < 1160)
      ? 36
      : 43
  const hour = now.getHours()
  // Someone still up after midnight has not started the morning.
  const greeting =
    hour >= 5 && hour < 12 ? 'Good morning' : hour >= 12 && hour < 18 ? 'Good afternoon' : 'Good evening'
  const day = localDate(now)
  const plan = data.plan[day]
  // Once dressed, what was worn matters more than what was planned.
  const entry = samples
    ? undefined
    : compactWears(
        data.worn?.filter((row) => row.date === day),
        (id) => data.items.some((p) => p.id === id),
      )[0]
  const worn = entry && wornLook(data, entry)
  const unplanned = !!worn && (!plan || keyFor(plan) !== keyFor(worn))
  const planned = worn ?? plan
  const parts = planned ? partOf(data.items, planned) : []
  const relevant =
    planned &&
    (!shown || keyFor(planned) !== keyFor(shown)) &&
    !!parts.length &&
    parts.length === planned.ids.length &&
    parts.every((p) => isPersonal(p) !== samples)
  const laundry = parts.some((p) => p.laundry)
  const logged = !!worn
  const next = offset(day, 1)
  const ahead = hour >= 17 && !samples ? data.plan[next] : undefined
  return (
    <>
      <View
        style={[
          spread,
          { marginBottom: notice && !wide ? 8 : compact ? 12 : 22, gap: 6 },
          stack && { flexDirection: 'column', alignItems: 'flex-start' },
        ]}
      >
        <View style={[row, { gap: compact ? 5 : 12, flexShrink: 1 }]}>
          <T f="h" heading size={greetingSize} lines={2} style={{ flexShrink: 1 }}>
            {greeting}
            {data.name ? ', ' + data.name : ''}
          </T>
          {(!compact || available >= 360) && <Stars size={compact ? 23 : 39} />}
        </View>
        <View style={[row, { gap: short ? 10 : 18 }]}>
          <WeatherTrigger
            ref={trigger}
            weather={data.weather}
            update={weatherUpdate}
            change={changeWeather}
            compact={short || available < 760}
          />
          {wide && notice}
        </View>
      </View>
      {!wide && notice && <View style={{ marginBottom: small ? 12 : 16 }}>{notice}</View>}
      {!!data.notes?.[day] && (
        <View style={[row, { gap: 8, marginBottom: 14 }]}>
          <StickyNote size={16} color={accent} />
          <T f="m" size={14} style={{ flexShrink: 1, lineHeight: 20 }}>
            {data.notes[day]}
          </T>
        </View>
      )}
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
          <Tap
            label={unplanned ? 'View what you wore today' : 'View today’s plan'}
            on={() => (unplanned ? viewWorn(planned) : view(planned, day))}
            style={[row, { flex: 1, gap: 12 }]}
          >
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
      {ahead && partOf(data.items, ahead).length === ahead.ids.length && (
        <Tomorrow data={data} look={ahead} note={data.notes?.[next]} on={() => view(ahead, next)} />
      )}
    </>
  )
}
