import React, { useMemo, useState } from 'react'
import { View } from 'react-native'
import { ChevronRight, Heart } from 'lucide-react-native'
import { Collage } from './Outfit'
import { dayLabel, upcoming } from './planDates'
import { savedCatalog, searchSaved } from './savedLooks'
import { keyFor, type Data, type Look } from './stylist'
import { Sheet, T, Tap, accent, muted, row, tile } from './ui'
import { WardrobeSearch } from './WardrobeGrid'
import { lastWorn, laundryNote } from './wear'

type Props = {
  data: Data
  // The day being planned.
  day: string
  today: string
  pick: (look: Look) => void
}

// Often the outfit for a day is one that was saved before, not a new idea.
export function PickSaved({ data, day, today, pick }: Props) {
  const [open, show] = useState(false)
  const [query, search] = useState('')
  const { saved, items, weather } = data
  const catalog = useMemo(() => {
    const all = savedCatalog({ saved, items, weather })
    return { ...all, outfits: all.outfits.filter((o) => !o.missing && !o.sample) }
  }, [saved, items, weather])
  const results = useMemo(() => searchSaved(catalog, query), [catalog, query])
  if (!catalog.outfits.length) return null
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
          {results.map(({ key, look, pieces, tint }) => {
            const other = planned.get(key)
            const about = [
              look.occasion,
              other ? 'Planned for ' + dayLabel(other) : lastWorn(data, look, today),
              laundryNote(pieces),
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
          {!results.length && <T color={muted}>No matching outfits. Try an item, color or occasion.</T>}
        </Sheet>
      )}
    </>
  )
}
