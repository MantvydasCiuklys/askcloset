import React from 'react'
import { View, useWindowDimensions } from 'react-native'
import { Bookmark, CircleMinus, History, Pencil, Plus, Tag, Wallet } from 'lucide-react-native'
import { Action, Round, T, Tap, accent, muted, row, ink, center } from './ui'
import { euro, type budgetNote } from './journal'
import { perWear } from './wearEstimate'

type Props = {
  status?: 'wish' | 'skipped' | 'bought'
  changed: boolean
  secondaryOnly?: boolean
  wish: () => void
  skip: () => void
  journal: () => void
  paid?: { price?: number; wears?: number; estimate: () => void; buy: () => void }
  budget?: ReturnType<typeof budgetNote>
}

export function DecisionActions({
  status,
  changed,
  wish,
  skip,
  save,
}: Pick<Props, 'status' | 'changed' | 'wish' | 'skip'> & { save: () => void }) {
  const { width, height } = useWindowDimensions()
  const saved = status === 'wish'
  const title = saved
    ? changed
      ? 'Update wishlist'
      : 'Saved · Edit'
    : status === 'skipped'
      ? 'Move to wishlist'
      : 'Save find'
  const tight = width < 370 || (height < 520 && width < 700)
  return (
    <View style={[row, { gap: 9, alignItems: 'stretch' }]}>
      <View style={[row, { flex: 1.6, alignItems: 'stretch', borderRadius: 14, backgroundColor: ink }]}>
        <Tap
          label={title}
          hint={status ? 'Edit wishlist details' : 'Save directly to your wishlist'}
          on={save}
          hover={{ backgroundColor: '#433351' }}
          style={[
            row,
            center,
            {
              gap: 7,
              minHeight: 46,
              borderRadius: 14,
              flex: 1,
              paddingHorizontal: 6,
              paddingVertical: 6,
            },
          ]}
        >
          {!(tight && status) && <Bookmark size={17} color="white" fill={saved ? 'white' : 'none'} />}
          <T size={tight ? 14 : 15} f="s" color="white" style={{ textAlign: 'center', flexShrink: 1 }}>
            {title}
          </T>
        </Tap>
        {!status && (
          <Tap
            label="Wishlist"
            hint="Add details before saving"
            on={wish}
            hover={{ backgroundColor: '#433351' }}
            style={[center, { width: 46, borderTopRightRadius: 14, borderBottomRightRadius: 14 }]}
          >
            <View
              style={[
                center,
                { width: '100%', minHeight: 24, borderLeftWidth: 1, borderColor: '#ffffff52' },
              ]}
            >
              <Pencil size={16} color="white" />
            </View>
          </Tap>
        )}
      </View>
      <Action
        label={status === 'skipped' && !changed ? 'Skipped' : 'Skip'}
        secondary
        on={skip}
        icon={tight && width >= 545 ? undefined : CircleMinus}
        style={{ flex: 1, gap: 6, paddingHorizontal: 6, height: 46 }}
      />
    </View>
  )
}

export function Budget({ over, text }: NonNullable<Props['budget']>) {
  return (
    <View style={[row, { gap: 7 }]} accessibilityLiveRegion="polite">
      <Wallet size={16} color={over ? '#904530' : accent} />
      <T f="m" size={14} color={over ? '#904530' : muted} style={{ flexShrink: 1 }}>
        {text}
      </T>
    </View>
  )
}

export function FindActions({
  status,
  changed,
  wish,
  skip,
  journal,
  paid,
  budget,
  secondaryOnly,
}: Props) {
  const { width } = useWindowDimensions()
  const tiny = width < 365
  const spread = secondaryOnly || width < 920
  const compact = secondaryOnly || width < 1190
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
  const priceLabel = value && value.length < 17 ? value : tiny ? 'Price check' : 'Cost per wear'
  const history = (
    <Round
      icon={History}
      label="Shopping history and wishlist"
      size={46}
      style={{ borderRadius: 14 }}
      on={journal}
    />
  )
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
      {!secondaryOnly && (
        <View style={[row, { gap: 8 }]}>
          <Action secondary icon={Bookmark} label={wishLabel} on={wish} style={layout} />
          <Action
            secondary
            icon={CircleMinus}
            label={status === 'skipped' && !changed ? 'Skipped' : 'Skip'}
            on={skip}
            style={layout}
          />
          {history}
        </View>
      )}
      {paid && (
        <View style={[row, { gap: 8 }]}>
          <Action
            secondary
            icon={Tag}
            label={priceLabel === 'Cost per wear' ? priceLabel : priceLabel + ', cost per wear'}
            hint={value}
            caption={priceLabel}
            on={paid.estimate}
            style={{ ...layout, ...(compact && { flex: 1.24 }) }}
          />
          <Action
            icon={tiny && secondaryOnly ? undefined : Plus}
            label="I bought it"
            hint="Add this purchase to your wardrobe"
            secondary
            on={paid.buy}
            style={layout}
          />
          {secondaryOnly && history}
        </View>
      )}
      {budget && <Budget {...budget} />}
    </View>
  )
}
