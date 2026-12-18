import React from 'react'
import { View, useWindowDimensions } from 'react-native'
import { Bookmark, CircleMinus, History, Plus, Tag } from 'lucide-react-native'
import { Action, Round, row } from './ui'
import { euro } from './journal'
import { perWear } from './wearEstimate'

type Props = {
  status?: 'wish' | 'skipped' | 'bought'
  changed: boolean
  wish: () => void
  skip: () => void
  journal: () => void
  paid?: { price?: number; wears?: number; estimate: () => void; buy: () => void }
}

export function FindActions({ status, changed, wish, skip, journal, paid }: Props) {
  const { width } = useWindowDimensions()
  const tiny = width < 365
  const spread = width < 920
  const compact = width < 1190
  const layout = {
    height: 46,
    gap: tiny ? 5 : 7,
    ...(compact && { flex: 1 }),
    paddingHorizontal: compact ? 6 : 14,
  }
  const value =
    paid?.price === undefined
      ? undefined
      : paid.wears
        ? perWear(paid.price, paid.wears) + ' / wear'
        : euro(paid.price)
  const wishLabel = status === 'wish' ? (changed ? 'Update' : 'Wishlisted') : 'Wishlist'
  return (
    <View
      style={{
        gap: 8,
        flexDirection: compact ? 'column' : 'row',
        alignSelf: spread ? 'stretch' : undefined,
        width: compact && !spread ? 356 : undefined,
      }}
    >
      <View style={[row, { gap: 8 }]}>
        <Action secondary icon={Bookmark} label={wishLabel} on={wish} style={layout} />
        <Action
          secondary
          icon={CircleMinus}
          label={status === 'skipped' && !changed ? 'Skipped' : 'Skip'}
          on={skip}
          style={layout}
        />
        <Round
          icon={History}
          label="Shopping history and wishlist"
          size={46}
          style={{ borderRadius: 14 }}
          on={journal}
        />
      </View>
      {paid && (
        <View style={[row, { gap: 8 }]}>
          <Action
            secondary
            icon={Tag}
            label="Cost per wear"
            hint={value}
            caption={value && value.length < 17 ? value : tiny ? 'Price check' : 'Cost per wear'}
            on={paid.estimate}
            style={{ ...layout, ...(compact && { flex: 1.24 }) }}
          />
          <Action
            icon={Plus}
            label="I bought it"
            hint="Add this purchase to your wardrobe"
            secondary
            on={paid.buy}
            style={layout}
          />
        </View>
      )}
    </View>
  )
}
