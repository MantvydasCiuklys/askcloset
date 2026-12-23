import React, { useMemo } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { ArrowRight } from 'lucide-react-native'
import { Collage } from './Outfit'
import { savedForToday } from './savedLooks'
import type { Data, Look } from './stylist'
import { T, Tap, muted, row, spread } from './ui'
import { lastWorn } from './wear'

type Props = {
  data: Data
  today: string
  // The outfit already on the page.
  shown?: Look
  view: (look: Look) => void
  all: () => void
}

// Outfits someone saved are easy to forget, so bring back the ones that fit the day.
export function SavedToday({ data, today, shown, view, all }: Props) {
  const { width } = useWindowDimensions()
  const outfits = useMemo(() => savedForToday(data, today, shown), [data, today, shown])
  if (!outfits.length) return null
  const columns = width < 600 ? 2 : width < 920 ? 3 : 4
  const gap = width < 600 ? 10 : 18
  return (
    <View style={{ gap: 12, marginTop: width < 600 ? 24 : 32 }}>
      <View style={[spread, { gap: 8 }]}>
        <T f="h" heading={2} size={width < 600 ? 22 : 27} style={{ flexShrink: 1 }}>
          From your saved outfits
        </T>
        <Tap label="View saved outfits" on={all} style={[row, { gap: 7, minHeight: 44 }]}>
          <T f="m" size={14}>
            {width < 600 ? 'View all' : 'View saved'}
          </T>
          <ArrowRight size={16} />
        </Tap>
      </View>
      <View style={{ flexDirection: 'row', marginHorizontal: -gap / 2 }}>
        {outfits.slice(0, columns).map(({ key, look, pieces, tint, latest }) => (
          <View key={key} style={{ width: `${100 / columns}%`, paddingHorizontal: gap / 2 }}>
            <Tap
              label={look.title}
              hint={[look.occasion, ...pieces.map((p) => p.name)].join(', ')}
              on={() => view(look)}
              style={{ gap: 7 }}
              hover={{ transform: [{ translateY: -2 }] }}
            >
              <Collage
                items={pieces}
                tint={tint}
                style={{ width: '100%', aspectRatio: 1.2, borderRadius: 16 }}
              />
              <View style={{ gap: 2 }}>
                <T f="s" size={14} lines={2}>
                  {look.title}
                </T>
                <T size={13} color={muted}>
                  {look.occasion}
                  {latest ? ' · ' + lastWorn(data, look, today)!.replaceAll(' ', '\u00a0') : ''}
                </T>
              </View>
            </Tap>
          </View>
        ))}
      </View>
    </View>
  )
}
