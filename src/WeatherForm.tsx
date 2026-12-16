import React, { useEffect, useRef, useState } from 'react'
import { Linking, Platform, View } from 'react-native'
import { Check, MapPin } from 'lucide-react-native'
import { conditions, type Weather } from './stylist'
import { Field, Action, T, Tap, Tags, line, muted } from './ui'
import { weatherAt } from './service'

export function WeatherForm({
  weather,
  on,
  guest,
}: {
  weather: Weather
  guest: boolean
  on: (w: Weather) => void
}) {
  const [temp, set] = useState(String(weather.temp))
  const [condition, choose] = useState(weather.condition)
  const [city, setCity] = useState(weather.city ?? '')
  const [error, warn] = useState('')
  const [busy, working] = useState(false)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const value = Number(temp.trim().replace(',', '.'))
  const valid = /^-?\d{1,2}([.,]\d{1,2})?$/.test(temp.trim()) && value >= -70 && value <= 60

  async function update() {
    working(true)
    warn('')
    try {
      const current = await weatherAt(city.trim())
      if (mounted.current) on(current)
    } catch {
      if (mounted.current) warn('Unable to get weather. Check the city name or set conditions manually.')
    } finally {
      if (mounted.current) working(false)
    }
  }
  return (
    <>
      {guest ? (
        <T color={muted} size={15} style={{ lineHeight: 22 }}>
          Set the conditions for your outfit.{' '}
          {Platform.OS === 'web'
            ? 'Sign in to get live weather for your city.'
            : 'Sign in on the web to get live weather.'}
        </T>
      ) : (
        <>
          <Field label="City" text="Enter your city" value={city} on={setCity} />
          <Action
            label={busy ? 'Checking weather…' : 'Use current weather'}
            disabled={busy || !city.trim()}
            icon={MapPin}
            on={update}
          />
          {error && (
            <T color="#904530" size={14}>
              {error}
            </T>
          )}
          <Tap label="Weather data by Open-Meteo" on={() => Linking.openURL('https://open-meteo.com/')}>
            <T color={muted} size={13} style={{ textAlign: 'center' }}>
              Weather by Open-Meteo ↗
            </T>
          </Tap>
        </>
      )}
      <View style={{ borderTopWidth: 1, borderTopColor: line, paddingTop: 16, gap: 15 }}>
        {!guest && (
          <T f="h" size={21}>
            Set manually
          </T>
        )}
        <Field label="Temperature (°C)" value={temp} numeric on={set} />
        {!valid && (
          <T color="#904530" size={14}>
            Enter a temperature between −70 and 60°C.
          </T>
        )}
        <Tags list={conditions} active={condition} on={choose} />
        <Action
          label="Apply conditions"
          secondary={!guest}
          disabled={!valid || busy}
          icon={Check}
          on={() => on({ temp: value, condition })}
        />
      </View>
    </>
  )
}
