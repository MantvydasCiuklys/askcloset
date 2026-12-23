import React, { useId, useLayoutEffect, useRef, useState } from 'react'
import { Linking, Platform, Text, TextInput, View, useWindowDimensions } from 'react-native'
import { Check, MapPin, Minus, Plus, X } from 'lucide-react-native'
import { conditions, type Weather } from './stylist'
import {
  Action,
  Round,
  Sky,
  T,
  Tap,
  accent,
  center,
  font,
  ink,
  lilac,
  line,
  muted,
  row,
  spread,
  useSheetWidth,
} from './ui'
import { weatherAt } from './service'
import {
  assumedWeather,
  cityName,
  cityWeather,
  nearbyCity,
  staleWeather,
  type WeatherUpdate,
} from './weatherStatus'
import { belowZero, readTemperature, toggleSign } from './weatherInput'

const provider = 'https://open-meteo.com/'
type Mode = 'city' | 'manual' | 'loading' | 'error'
const danger = '#963d4b'
const border = (selected: boolean) => ({
  borderWidth: 1,
  borderRadius: 12,
  borderColor: selected ? accent : line,
  backgroundColor: selected ? lilac : 'white',
})

function WeatherField({
  kind,
  value,
  change,
  submit,
  error,
  partial,
}: {
  kind: 'city' | 'temperature'
  value: string
  change: (text: string) => void
  submit: () => void
  error?: string
  partial?: boolean
}) {
  const field = useRef<TextInput>(null)
  const id = useId()
  const [focus, setFocus] = useState(false)
  const { width, fontScale } = useWindowDimensions()
  const city = kind === 'city'
  const negative = !city && belowZero(value)
  const roomy = width / fontScale >= 380
  // A few degrees up or down should not need the keyboard.
  function step(by: number) {
    const { value: now } = readTemperature(value)
    change(String(Math.max(-70, Math.min(60, Math.round((now ?? 0) + by)))))
  }
  const invalid = !!error && !(partial && focus)
  const hint = city
    ? 'Submit to use current weather for this city.'
    : 'Use Below zero for negative temperatures.'
  return (
    <View style={{ gap: 7 }}>
      <View style={[row, { gap: 8, flexWrap: 'wrap' }]}>
        {!city && <Round label="Colder" icon={Minus} size={44} on={() => step(-1)} />}
        <View
          style={[
            row,
            {
              gap: 8,
              minHeight: 48,
              paddingLeft: focus ? 11 : 12,
              paddingRight: (city ? 2 : 12) - (focus ? 1 : 0),
              flexGrow: 1,
              flexBasis: city ? 105 : 80,
              borderWidth: focus ? 2 : 1,
              borderRadius: 12,
              borderColor: invalid ? danger : focus ? accent : '#d7d4da',
            },
          ]}
        >
          {city && <MapPin size={18} color={muted} />}
          <TextInput
            ref={field}
            {...(Platform.OS === 'web' && {
              dataSet: { focusBorder: 'true' },
              'aria-invalid': !city && invalid,
              'aria-describedby': error ? id : undefined,
            })}
            accessibilityLabel={city ? 'City' : 'Temperature (°C)'}
            accessibilityHint={error || hint}
            value={value}
            onChangeText={change}
            placeholder={city ? 'Enter a city' : 'e.g. 18'}
            autoCapitalize={city ? 'words' : 'none'}
            maxLength={city ? 100 : 70}
            keyboardType={city ? 'default' : 'decimal-pad'}
            returnKeyType={city ? 'search' : 'done'}
            onSubmitEditing={submit}
            placeholderTextColor={muted}
            autoCorrect={false}
            autoComplete="off"
            onFocus={() => setFocus(true)}
            onBlur={() => setFocus(false)}
            selectionColor={accent}
            style={{
              minWidth: 0,
              flex: 1,
              minHeight: 44,
              color: ink,
              fontFamily: font.r,
              fontSize: 16,
              ...(Platform.OS === 'web' && { outlineWidth: 0 }),
            }}
          />
          {city && !!value && (
            <Round
              icon={X}
              size={44}
              glyph={17}
              label="Clear city"
              plain
              on={() => {
                change('')
                field.current?.focus()
              }}
            />
          )}
          {!city && !/[°℃]/.test(value) && (
            <T color={muted} size={16}>
              °C
            </T>
          )}
        </View>
        {!city && <Round label="Warmer" icon={Plus} size={44} on={() => step(1)} />}
        {!city && (
          <Tap
            label="Below zero"
            selected={negative}
            on={() => {
              change(toggleSign(value))
              if (partial) field.current?.focus()
            }}
            style={[row, center, border(negative), { gap: 7, minHeight: 48, paddingHorizontal: 14 }]}
          >
            <T size={19} f="m" color={negative ? accent : ink}>
              ±
            </T>
            {roomy && (
              <T f="m" size={14} color={negative ? accent : ink}>
                Below zero
              </T>
            )}
          </Tap>
        )}
      </View>
      {/* Keep partial input guidance in place on blur so a tap on the sign button can finish. */}
      {!!error && (
        <View nativeID={id} accessibilityLiveRegion="polite">
          <T color={invalid ? danger : muted} size={14}>
            {error}
          </T>
        </View>
      )}
    </View>
  )
}

export function WeatherForm({
  weather,
  weatherUpdate,
  on,
  guest,
}: {
  weather: Weather
  weatherUpdate?: WeatherUpdate
  guest: boolean
  on: (w: Weather) => void
}) {
  const [temp, setTemp] = useState(String(weather.temp))
  const [condition, setCondition] = useState(weather.condition)
  const assumed = assumedWeather(weather)
  const [city, setCity] = useState(() => weather.city ?? (assumed && !guest ? nearbyCity() : ''))
  const initial = guest || !(weather.city || (assumed && city)) ? 'manual' : 'city'
  const [mode, setMode] = useState<Mode>(initial)
  const name = cityName(city)
  const sameCity = name.toLowerCase() === cityName(weather.city ?? '').toLowerCase()
  const background = !guest && sameCity ? weatherUpdate : undefined
  const busy = mode === 'loading' || background?.status === 'loading'
  const failed = background?.status === 'failed'
  const fresh = background?.updated
  const cityAction = busy
    ? 'Checking weather…'
    : failed
      ? 'Retry weather update'
      : fresh
        ? 'Use updated weather'
        : 'Use current weather'
  const age = staleWeather(weather, Date.now())
  const detail =
    mode === 'manual' || !sameCity || !age
      ? undefined
      : fresh
        ? 'Now ' + fresh.temp + '°C · ' + fresh.condition
        : failed
          ? 'Couldn’t refresh. ' + age + '.'
          : age
  const error =
    mode === 'error' && !failed
      ? 'Couldn’t load weather. Check the city or set conditions manually.'
      : undefined
  const { fontScale, width, height } = useWindowDimensions()
  const compact = height < 630
  const sideBySide = !guest && width >= 650 && height < 540 && fontScale <= 1.05
  useSheetWidth(sideBySide ? 680 : undefined)

  // Each edit immediately supersedes the lookup, including a change back to
  // the same city. Reuse an outstanding request only on explicit resubmission.
  const active = useRef<symbol | undefined>(undefined)
  const pending = useRef(new Map<string, Promise<Weather | undefined>>()).current
  useLayoutEffect(() => {
    setMode(initial)
    return () => {
      active.current = undefined
      pending.clear()
    }
  }, [guest, initial, pending])

  function edited(next: 'manual' | 'city' = 'manual') {
    active.current = undefined
    setMode(next)
  }

  async function update() {
    if (guest || !name || active.current || busy) return
    const id = Symbol()
    active.current = id
    setMode('loading')
    const key = name.toLowerCase()
    const result =
      pending.get(key) ??
      (failed ? background.retry() : fresh ? Promise.resolve(fresh) : cityWeather(name, weatherAt))
    pending.set(key, result)
    const current = await result
    if (pending.get(key) === result) pending.delete(key)
    if (active.current !== id) return
    active.current = undefined
    if (!current) {
      setMode('error')
      return
    }
    setMode('city')
    on(current)
  }

  function changeCity(text: string) {
    edited(text.trim() ? 'city' : 'manual')
    setCity(text)
  }

  function changeTemp(text: string) {
    edited()
    setTemp(text)
  }

  const reading = readTemperature(temp)
  function apply() {
    if (reading.value === undefined) return
    edited()
    on({ temp: reading.value, condition, updated: Date.now() })
  }

  const narrow = Math.min(width - 40, 430) / fontScale < 280
  return (
    <View style={sideBySide ? { flexDirection: 'row', gap: 16 } : { gap: compact ? 10 : 18 }}>
      {!guest && (
        <View style={{ gap: compact ? 6 : 10, width: sideBySide ? '39%' : '100%' }}>
          <View style={{ gap: compact ? 1 : 3 }}>
            <View style={[spread, { gap: 8, flexWrap: 'wrap' }]}>
              <T f="s" size={14}>
                City
              </T>
              <Text
                accessibilityRole="link"
                accessibilityLabel="Weather by Open-Meteo"
                {...(Platform.OS === 'web'
                  ? { href: provider, hrefAttrs: { target: '_blank', rel: 'noopener noreferrer' } }
                  : { onPress: () => Linking.openURL(provider) })}
                style={{
                  color: muted,
                  fontSize: 13,
                  fontFamily: font.m,
                  lineHeight: 18,
                  paddingVertical: 13,
                }}
              >
                Weather by Open-Meteo ↗
              </Text>
            </View>
            <WeatherField kind="city" value={city} change={changeCity} submit={update} error={error} />
          </View>
          {!!detail && (
            <View accessibilityLiveRegion="polite">
              <T color={failed ? '#714712' : muted} size={13}>
                {detail}
              </T>
            </View>
          )}
          <View accessibilityLiveRegion="polite" accessibilityState={{ busy }}>
            <Action
              label={cityAction}
              disabled={busy || !name}
              on={update}
              secondary={mode === 'manual'}
              style={{ height: compact ? 46 : 50 }}
            />
          </View>
        </View>
      )}
      <View
        style={[
          { gap: compact && !sideBySide ? 8 : compact ? 10 : 14 },
          !guest &&
            (sideBySide
              ? { borderLeftWidth: 1, borderLeftColor: line, paddingLeft: 16, flex: 1 }
              : { borderTopWidth: 1, borderTopColor: line, paddingTop: compact ? 8 : 16 }),
        ]}
      >
        {guest ? (
          <T color={muted} style={{ lineHeight: 21 }}>
            Set today’s weather to guide outfit suggestions.
          </T>
        ) : (
          <View style={{ gap: 3 }}>
            <T heading={2} f="h" size={21}>
              Set manually
            </T>
            {!!weather.city && (
              <T color={muted} size={14}>
                Manual weather turns off city updates.
              </T>
            )}
          </View>
        )}
        <View style={{ gap: 6 }}>
          <T size={14} f="s">
            Temperature
          </T>
          <WeatherField
            kind="temperature"
            value={temp}
            change={changeTemp}
            submit={apply}
            error={reading.error}
            partial={reading.partial}
          />
        </View>
        <View style={[row, { gap: 6, flexWrap: 'wrap', alignItems: 'stretch' }]}>
          {conditions.map((name) => {
            const selected = name === condition
            return (
              <Tap
                key={name}
                label={name}
                selected={selected}
                on={() => {
                  edited()
                  setCondition(name)
                }}
                style={[
                  border(selected),
                  {
                    alignItems: 'center',
                    gap: 5,
                    paddingVertical: compact ? 6 : 9,
                    flexBasis: narrow ? '27%' : 0,
                    flexGrow: name === 'Partly cloudy' ? 1.2 : 1,
                  },
                ]}
              >
                <Sky weather={{ temp: reading.value ?? 0, condition: name }} size={25} />
                <View style={[center, { flexGrow: 1 }]}>
                  <T
                    f={selected ? 's' : 'm'}
                    size={13}
                    color={selected ? accent : ink}
                    style={{ textAlign: 'center' }}
                  >
                    {name}
                  </T>
                </View>
              </Tap>
            )
          })}
        </View>
        <Action
          label="Apply conditions"
          secondary={!guest && mode !== 'manual'}
          disabled={reading.value === undefined}
          icon={Check}
          on={apply}
          style={{ height: compact ? 46 : 50 }}
        />
        {guest && (
          <T color={muted} size={14} style={{ textAlign: 'center' }}>
            {Platform.OS === 'web'
              ? 'Sign in to get live weather for your city.'
              : 'Sign in on the web to get live weather.'}
          </T>
        )}
      </View>
    </View>
  )
}
