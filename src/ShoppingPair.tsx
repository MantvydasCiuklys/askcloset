import React from 'react'
import { View, useWindowDimensions } from 'react-native'
import { Plus, Shirt } from 'lucide-react-native'
import type { Piece } from './stylist'
import { Action, Photo, Sheet, T, accent, center, lilac, muted, row, tile } from './ui'
import { fabricLabel } from './fabric'
import { matchDetails } from './purchaseMatch'

type PairProps = { a: Piece; b: Piece; sample: boolean; worn?: string }

export function PhotoPair({ a, b, sample, worn }: PairProps) {
  const source = a.photo ? 'Your photo' : a.template ? 'Reference image' : 'Sample find'
  const owned = sample ? 'Sample wardrobe' : b.template ? 'Your basic' : 'In your wardrobe'
  return (
    <View style={[row, { gap: 12, alignItems: 'flex-start' }]}>
      {[a, b].map((p, i) => (
        <View key={p.id} style={{ flex: 1, gap: 5 }}>
          <View
            style={[
              center,
              {
                aspectRatio: 1,
                width: '100%',
                backgroundColor: i ? tile : lilac,
                padding: 13,
                borderRadius: 17,
                marginBottom: 6,
              },
            ]}
          >
            <Photo item={p} shadow />
          </View>
          <T color={muted} f="m" size={13}>
            {i ? owned : source}
          </T>
          <T f="s" size={16}>
            {p.name}
          </T>
          <T color={muted} size={14}>
            {[a.category !== b.category && p.category, p.color, fabricLabel(p), p.style]
              .filter(Boolean)
              .join(' · ')}
          </T>
          {!!i && !!worn && (
            <T f="m" size={14} color={accent} style={{ lineHeight: 19 }}>
              {worn}
            </T>
          )}
          {!!p.note && (
            <T size={14} style={{ lineHeight: 19 }}>
              {p.note}
            </T>
          )}
        </View>
      ))}
    </View>
  )
}

type RepeatProps = {
  candidate: Piece
  owned: Piece
  worn?: string
  inspect: (piece: Piece) => void
  buy: () => void
  close: () => void
}

export function RepeatPurchase({ candidate, owned, worn, inspect, buy, close }: RepeatProps) {
  const { width, height } = useWindowDimensions()
  const across = width >= 540 && height < 530
  return (
    <Sheet title="Already in your wardrobe?" close={close} width={across ? 738 : 478}>
      <View style={across ? [row, { gap: 24 }] : { gap: 16 }}>
        <View style={across && { flex: 1.1 }}>
          <PhotoPair a={candidate} b={owned} sample={false} worn={worn} />
        </View>
        <View style={{ gap: 12, ...(across && { flex: 1 }) }}>
          <T size={15} color={muted} style={{ lineHeight: 21 }}>
            {matchDetails(candidate, owned)}
            {owned.laundry && ' Your item is in the laundry.'}
          </T>
          <Action
            label="View my item"
            icon={Shirt}
            on={() => {
              close()
              inspect(owned)
            }}
          />
          <Action
            label="Add a separate item"
            icon={Plus}
            secondary
            on={() => {
              close()
              buy()
            }}
          />
        </View>
      </View>
    </Sheet>
  )
}
