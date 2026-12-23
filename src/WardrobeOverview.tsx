import React, { useMemo } from 'react'
import { View } from 'react-native'
import { ChevronRight } from 'lucide-react-native'
import { basicColors } from './basicColors'
import { euro } from './journal'
import { wardrobeOverview } from './overview'
import { localDate, type Category, type Data, type Piece } from './stylist'
import { Photo, Sheet, T, Tap, accent, line, lilac, muted, row, tile } from './ui'
import { restingDays } from './wardrobeFilters'

type Props = {
  data: Data
  items: Piece[]
  close: () => void
  category: (name: Category) => void
  color: (name: string) => void
  resting: () => void
  price: () => void
  select: (item: Piece) => void
}

function Fact({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, padding: 14, borderRadius: 16, backgroundColor: lilac, gap: 3 }}>
      <T f="h" size={27} color={accent}>
        {value}
      </T>
      <T size={14} color={muted} style={{ lineHeight: 19 }}>
        {label}
      </T>
    </View>
  )
}

function Heading({ children }: { children: string }) {
  return (
    <T f="s" size={16} heading={2}>
      {children}
    </T>
  )
}

export function WardrobeOverviewSheet({
  data,
  items,
  close,
  category,
  color,
  resting,
  price,
  select,
}: Props) {
  const today = localDate()
  const {
    kinds,
    colors,
    paid,
    logged,
    recent,
    best,
    alike,
    resting: unworn,
  } = useMemo(() => wardrobeOverview(data, items, today), [data, items, today])
  // Hiding one or two colors would take as much room as showing them.
  const shown = colors.length > 10 ? 8 : 10
  const most = kinds[0]?.count ?? 1
  return (
    <Sheet title="Your wardrobe" close={close}>
      <View style={[row, { gap: 10, alignItems: 'stretch' }]}>
        <Fact value={String(items.length)} label={items.length === 1 ? 'piece' : 'pieces'} />
        {logged && <Fact value={String(recent)} label={`worn in the last ${restingDays} days`} />}
      </View>
      {paid.count > 0 && (
        <T size={15} style={{ lineHeight: 22 }}>
          You paid {euro(paid.cents)} for{' '}
          {paid.count === items.length ? 'everything here' : `the ${paid.count} with a price`}.
        </T>
      )}
      {paid.count < items.length && (
        <Tap
          label="Add prices"
          on={price}
          style={[row, { gap: 12, minHeight: 48, borderRadius: 12 }]}
          hover={{ backgroundColor: tile }}
        >
          <T f="m" size={15} style={{ flex: 1, lineHeight: 21 }}>
            {paid.count
              ? `${items.length - paid.count} without a price`
              : 'Add what you paid to see the cost per wear'}
          </T>
          <T f="s" size={14} color={accent}>
            Add
          </T>
          <ChevronRight size={16} color={accent} />
        </Tap>
      )}
      {unworn > 0 && (
        <Tap
          label={`Show ${unworn} not worn in ${restingDays} days`}
          on={resting}
          style={[row, { gap: 12, minHeight: 48, borderRadius: 12 }]}
          hover={{ backgroundColor: tile }}
        >
          <T f="m" size={15} style={{ flex: 1, lineHeight: 21 }}>
            {unworn === 1 ? '1 piece' : `${unworn} pieces`} not worn in {restingDays} days
          </T>
          <T f="s" size={14} color={accent}>
            Show
          </T>
          <ChevronRight size={16} color={accent} />
        </Tap>
      )}
      <View style={{ gap: 2 }}>
        <Heading>By type</Heading>
        {kinds.map(({ name, count }) => (
          <Tap
            key={name}
            label={`Show ${count} in ${name}`}
            on={() => category(name)}
            style={[row, { gap: 12, minHeight: 44, borderRadius: 12 }]}
            hover={{ backgroundColor: tile }}
          >
            <T f="m" size={15} style={{ width: 96 }}>
              {name}
            </T>
            <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: tile }}>
              <View
                style={{
                  height: 8,
                  borderRadius: 4,
                  width: `${(count / most) * 100}%`,
                  backgroundColor: accent,
                }}
              />
            </View>
            <T f="s" size={15} style={{ minWidth: 26, textAlign: 'right' }}>
              {count}
            </T>
          </Tap>
        ))}
      </View>
      <View style={{ gap: 10 }}>
        <Heading>By color</Heading>
        <View style={[row, { gap: 8, flexWrap: 'wrap' }]}>
          {colors.slice(0, shown).map(({ name, count }) => (
            <Tap
              key={name}
              label={`Show ${count} in ${name}`}
              on={() => color(name)}
              style={[
                row,
                {
                  gap: 8,
                  minHeight: 44,
                  paddingHorizontal: 12,
                  borderRadius: 22,
                  borderWidth: 1,
                  borderColor: line,
                  maxWidth: '100%',
                },
              ]}
              hover={{ backgroundColor: tile }}
            >
              {!!basicColors[name] && (
                <View
                  style={{
                    width: 16,
                    height: 16,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: line,
                    backgroundColor: basicColors[name],
                  }}
                />
              )}
              <T f="m" size={14} lines={1} style={{ flexShrink: 1 }}>
                {name}
              </T>
              <T size={14} color={muted}>
                {count}
              </T>
            </Tap>
          ))}
        </View>
        {colors.length > shown && (
          <T size={14} color={muted}>
            And {colors.length - shown} more in Filters.
          </T>
        )}
      </View>
      {best.length > 0 && (
        <View style={{ gap: 4 }}>
          <Heading>Best value</Heading>
          {best.map(({ item, days, cents }) => (
            <Tap
              key={item.id}
              label={'View ' + item.name}
              hint={`${euro(cents)} per wear`}
              on={() => select(item)}
              style={[row, { gap: 12, minHeight: 60, borderRadius: 12 }]}
              hover={{ backgroundColor: tile }}
            >
              <View style={{ width: 44, height: 48 }}>
                <Photo item={item} thumbnail />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <T f="s" size={15} lines={2}>
                  {item.name}
                </T>
                <T size={14} color={muted}>
                  {euro(cents)} per wear · {days} days
                </T>
              </View>
              <ChevronRight size={16} color={muted} />
            </Tap>
          ))}
        </View>
      )}
      {alike.length > 0 && (
        <View style={{ gap: 14 }}>
          <View style={{ gap: 4 }}>
            <Heading>Much alike</Heading>
            <T size={14} color={muted} style={{ lineHeight: 20 }}>
              Same type and color. Good to know before you buy another.
            </T>
          </View>
          {alike.map((group) => (
            <View key={group[0].item.id} style={{ gap: 8 }}>
              <T f="m" size={15}>
                {group[0].item.name} · {group.length}
              </T>
              <View style={[row, { gap: 10, flexWrap: 'wrap', alignItems: 'flex-start' }]}>
                {group.slice(0, 8).map(({ item, days }) => {
                  const worn = !days ? 'Not worn' : days === 1 ? 'Worn once' : `Worn ${days} days`
                  return (
                    <Tap
                      key={item.id}
                      label={'View ' + item.name + (logged ? ', ' + worn.toLowerCase() : '')}
                      on={() => select(item)}
                      style={{ width: 84, gap: 5 }}
                    >
                      <View style={{ height: 88, borderRadius: 12, backgroundColor: tile, padding: 8 }}>
                        <Photo item={item} thumbnail />
                      </View>
                      {logged && (
                        <T size={13} color={muted} style={{ textAlign: 'center' }}>
                          {worn}
                        </T>
                      )}
                    </Tap>
                  )
                })}
              </View>
            </View>
          ))}
        </View>
      )}
    </Sheet>
  )
}
