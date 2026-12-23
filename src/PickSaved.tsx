import React, { useMemo, useState } from 'react'
import { View } from 'react-native'
import { ChevronRight, Heart } from 'lucide-react-native'
import { Collage } from './Outfit'
import { dateOf, dayLabel, upcoming } from './planDates'
import { savedCatalog, searchSaved } from './savedLooks'
import { keyFor, type Data, type Look } from './stylist'
import { Sheet, T, Tap, accent, muted, row, tile } from './ui'
import { WardrobeSearch } from './WardrobeGrid'
import { lastWorn, laundryNote } from './wear'
import { weatherFor } from './weatherStatus'

type Props = {
  data: Data
  // The day being planned, or one that has passed and is being logged.
  day: string
  today: string
  without?: string[]
  pick: (look: Look) => void
}

// Often the outfit for a day is one that was saved before, not a new idea.
export function PickSaved({ data, day, today, without, pick }: Props) {
  const [open, show] = useState(false)
  const [query, search] = useState('')
  const past = day < today
  const { saved, items } = data
  const weather = useMemo(() => weatherFor(dateOf(day), data.weather), [day, data.weather])
  const catalog = useMemo(() => {
    const all = savedCatalog({ saved, items, weather })
    const outfits = all.outfits.filter((o) => !o.missing && !o.sample)
    // Summer dresses would only be in the way when planning a cold day.
    if (!past) outfits.sort((a, b) => Number(b.suits) - Number(a.suits))
    return { ...all, outfits }
  }, [saved, items, weather, past])
  const results = useMemo(() => searchSaved(catalog, query), [catalog, query])
  if (!catalog.outfits.some((o) => !without?.includes(o.key))) return null
  const shown = results.filter((o) => !without?.includes(o.key))
  const planned = new Map(
    upcoming(data, today).flatMap(({ date, look }) =>
      look && date !== day ? [[keyFor(look), date] as const] : [],
    ),
  )
  return (
    <>
      <Tap
        label="Choose a saved outfit"
        on={() => show(true)}
        style={[row, { gap: 7, minHeight: 44, alignSelf: 'flex-start' }]}
      >
        <Heart size={16} color={accent} />
        <T f="s" size={14} color={accent}>
          Choose a saved outfit
        </T>
      </Tap>
      {open && (
        <Sheet title="Your saved outfits" close={() => show(false)}>
          {catalog.outfits.length > 6 && (
            <View style={row}>
              <WardrobeSearch label="Search outfits" query={query} change={search} />
            </View>
          )}
          {shown.map(({ key, look, pieces, tint }) => {
            const other = past ? undefined : planned.get(key)
            const about = [
              look.occasion,
              other ? 'Planned for ' + dayLabel(other) : lastWorn(data, look, today),
              // What is in the wash now says nothing about a day that has passed.
              !past && laundryNote(pieces),
            ].filter(Boolean)
            return (
              <Tap
                key={key}
                label={look.title}
                hint={about.join(', ')}
                on={() => {
                  show(false)
                  pick(look)
                }}
                style={[row, { gap: 13, borderRadius: 16 }]}
                hover={{ backgroundColor: tile }}
              >
                <Collage
                  items={pieces}
                  tint={tint}
                  style={{ width: 96, height: 78, borderRadius: 13 }}
                />
                <View style={{ flex: 1, gap: 3 }}>
                  <T f="s" size={16} lines={2}>
                    {look.title}
                  </T>
                  <T size={14} color={muted} style={{ lineHeight: 19 }}>
                    {about.join(' · ')}
                  </T>
                </View>
                <ChevronRight size={17} color={muted} />
              </Tap>
            )
          })}
          {!shown.length && <T color={muted}>No matching outfits. Try an item, color or occasion.</T>}
        </Sheet>
      )}
    </>
  )
}
