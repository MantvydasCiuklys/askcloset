import React, { useState } from 'react'
import { View } from 'react-native'
import { ChevronRight, Shirt } from 'lucide-react-native'
import { BuildOutfit } from './BuildOutfit'
import { Collage } from './Outfit'
import { keyFor, makeLook, partOf, type Data, type Look } from './stylist'
import { Action, T, Tap, accent, center, lilac, muted, row, tile } from './ui'
import { compactWears, wearStatus } from './wear'

type Props = {
  data: Data
  date: string
  view: (look: Look) => void
  log: (look: Look, date: string) => void
}

// A day that has passed without a plan. It has nothing left to suggest, only
// what was worn, or a way to write that down.
export function PastDay({ data, date, view, log }: Props) {
  const [logging, start] = useState(false)
  const owned = new Set(data.items.map((p) => p.id))
  const entries = compactWears(
    data.worn?.filter((entry) => entry.date === date),
    (id) => owned.has(id),
  )
  return (
    <>
      {entries.map((entry, i) => {
        const pieces = partOf(data.items, entry)
        const own = data.saved.find((s) => keyFor(s) === keyFor(entry))
        const look = own ?? makeLook(pieces, entry.occasion)
        const partial = wearStatus(pieces) === 'partial'
        const title = pieces.length === 1 ? pieces[0].name : look.title
        return (
          <Tap
            key={keyFor(entry)}
            label={'Worn, ' + title}
            disabled={partial}
            on={() => view(look)}
            style={{ gap: 12 }}
          >
            <Collage
              items={pieces}
              tint={i}
              style={{ width: '100%', aspectRatio: 1.75, borderRadius: 20 }}
            />
            <View style={[row, { gap: 12 }]}>
              <View style={{ flex: 1, gap: 3 }}>
                <T f="h" size={23}>
                  {title}
                </T>
                <T color={muted} size={14}>
                  Worn · {entry.occasion}
                </T>
              </View>
              {!partial && <ChevronRight size={18} color={muted} />}
            </View>
          </Tap>
        )
      })}
      {entries.length ? (
        <Tap
          label="Log another outfit"
          on={() => start(true)}
          style={[row, { minHeight: 44, alignSelf: 'flex-start' }]}
        >
          <T f="s" size={14} color={accent}>
            Log another outfit
          </T>
        </Tap>
      ) : (
        <View style={{ backgroundColor: tile, borderRadius: 18, gap: 14, padding: 16 }}>
          <View style={[row, { gap: 14 }]}>
            <View style={[center, { width: 50, height: 50, borderRadius: 25, backgroundColor: lilac }]}>
              <Shirt size={23} strokeWidth={1.7} color={accent} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <T f="h" size={20}>
                What did you wear?
              </T>
              <T size={14} color={muted} style={{ lineHeight: 20 }}>
                Log it to see how often you wear each piece.
              </T>
            </View>
          </View>
          <Action label="Log an outfit" on={() => start(true)} />
        </View>
      )}
      {logging && (
        <BuildOutfit
          data={data}
          day={date}
          save={(look) => log(look, date)}
          close={() => start(false)}
        />
      )}
    </>
  )
}
