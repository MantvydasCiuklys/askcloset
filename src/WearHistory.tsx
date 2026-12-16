import React, { useMemo, useState } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { Check, ChevronRight, History, Shirt, Trash2 } from 'lucide-react-native'
import { wearKey, wearStats, wearOf, wasWorn, costPerWear } from './wear'
import {
  localDate,
  makeLook,
  partOf,
  isPersonal,
  type Data,
  type Look,
  type Piece,
  type Wear,
} from './stylist'
import { euro } from './journal'
import { Collage } from './Outfit'
import {
  T,
  Tap,
  Action,
  Round,
  Photo,
  accent,
  muted,
  ink,
  line,
  lilac,
  tile,
  row,
  spread,
  center,
} from './ui'

function label(date: string) {
  return date === localDate()
    ? 'Today'
    : new Date(date + 'T12:00:00').toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        ...(date.slice(0, 4) !== localDate().slice(0, 4) ? { year: 'numeric' } : {}),
      })
}

export function WearAction({
  data,
  look,
  onWear,
}: {
  data: Data
  look: Look
  onWear: (look: Look) => void
}) {
  const items = partOf(data.items, look)
  if (!items.length || items.some((p) => !isPersonal(p) || p.laundry)) return null
  const logged = wasWorn(data, wearOf(look, localDate()))
  return (
    <Action
      label={logged ? 'Remove from today’s wear history' : 'I wore this today'}
      caption={logged ? 'Worn today' : 'I wore this today'}
      secondary
      icon={logged ? Check : Shirt}
      on={() => onWear(look)}
      style={logged ? { borderColor: lilac, backgroundColor: lilac } : undefined}
    />
  )
}

function costs(data: Data, p: Piece, days: number) {
  const per = costPerWear(data, p.id, days)
  return (
    days + (days === 1 ? ' day' : ' days') + (per !== undefined ? ' · ' + euro(per) + ' per wear' : '')
  )
}

export function WearSummary({ data, item, open }: { data: Data; item: Piece; open: () => void }) {
  const stats = wearStats(data.worn).get(item.id)
  if (!stats) return null
  return (
    <Tap
      label={'View wear history for ' + item.name}
      on={open}
      style={[row, { gap: 10, minHeight: 44 }]}
    >
      <History size={18} color={accent} />
      <View style={{ flex: 1, gap: 3 }}>
        <T f="s" size={15}>
          {'Worn ' + costs(data, item, stats.days)}
        </T>
        <T color={muted} size={14}>
          Last worn {stats.latest === localDate() ? 'today' : label(stats.latest)}
        </T>
      </View>
      <ChevronRight size={17} color={muted} />
    </Tap>
  )
}

type Props = {
  data: Data
  view: (look: Look) => void
  today: () => void
  select: (item: Piece) => void
  remove: (item: Wear) => void
  filter?: string
  clear: () => void
}

export function WearHistory({ data, view, today, select, remove, filter, clear }: Props) {
  const { width: w } = useWindowDimensions()
  const [limit, more] = useState(12)
  const compact = w < 620
  const byId = useMemo(() => new Map(data.items.map((p) => [p.id, p])), [data.items])
  const focus = filter ? byId.get(filter) : undefined
  const entries = useMemo(
    () =>
      [...(data.worn ?? [])]
        .filter((entry) => !focus || entry.ids.includes(focus.id))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [data.worn, focus],
  )
  const stats = useMemo(() => wearStats(data.worn), [data.worn])
  const favorites = Array.from(stats)
    .flatMap(([id, stat]) => {
      const item = byId.get(id)
      return item && isPersonal(item) && stat.days > 1 ? [{ item, stat }] : []
    })
    .sort((a, b) => b.stat.days - a.stat.days)
    .slice(0, 3)
  if (!entries.length)
    return (
      <View style={[center, { paddingVertical: 35, gap: 15 }]}>
        <View style={[center, { height: 66, width: 66, borderRadius: 33, backgroundColor: lilac }]}>
          <History size={29} color={accent} />
        </View>
        <T f="h" size={25}>
          What you’ve worn
        </T>
        <T color={muted} size={15} style={{ textAlign: 'center', maxWidth: 345, lineHeight: 22 }}>
          Tap “Wear today” on one of your outfits. Your history helps us rotate pieces and find matches
          for your favorites.
        </T>
        <Action label="See today’s looks" on={today} icon={Shirt} />
      </View>
    )
  return (
    <View style={{ gap: 22 }}>
      <View style={[spread, { gap: 10, flexWrap: 'wrap' }]}>
        <View style={{ gap: 5, flexShrink: 1 }}>
          <T size={compact ? 24 : 30} f="h">
            {focus?.name ?? 'Wear history'}
          </T>
          <T color={muted} size={14} style={{ lineHeight: 20 }}>
            {focus
              ? costs(data, focus, stats.get(focus.id)?.days ?? 0)
              : 'Each piece counts once per day, even if you change outfits.'}
          </T>
        </View>
        {focus && <Action label="Show all" secondary on={clear} style={{ height: 40 }} />}
      </View>
      {!focus && favorites.length > 0 && (
        <View style={{ gap: 10 }}>
          <T f="s" size={16}>
            Most worn
          </T>
          <View style={{ gap: 10, flexDirection: w < 880 ? 'column' : 'row' }}>
            {favorites.map(({ item, stat }) => (
              <Tap
                key={item.id}
                label={'View ' + item.name}
                on={() => select(item)}
                style={[
                  row,
                  {
                    gap: 12,
                    flex: w >= 880 ? 1 : undefined,
                    backgroundColor: tile,
                    padding: 12,
                    borderRadius: 16,
                  },
                ]}
              >
                <View style={{ width: 50, height: 56 }}>
                  <Photo item={item} />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <T f="s" size={15} lines={1}>
                    {item.name}
                  </T>
                  <T color={muted} size={14}>
                    {costs(data, item, stat.days)}
                  </T>
                </View>
                <ChevronRight size={16} color={muted} />
              </Tap>
            ))}
          </View>
        </View>
      )}
      <View>
        {entries.slice(0, limit).map((entry, i) => {
          const items = entry.ids.flatMap((id) => byId.get(id) ?? [])
          if (!items.length) return null
          const look = makeLook(items, entry.occasion)
          const date = label(entry.date)
          return (
            <View
              key={wearKey(entry) + '-' + i}
              style={[
                row,
                { gap: 6, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: line },
              ]}
            >
              <Tap
                label={'View ' + look.title + ' worn ' + date}
                style={[row, { flex: 1, gap: compact ? 13 : 24 }]}
                on={() => view(look)}
              >
                <Collage
                  items={items}
                  portrait={compact}
                  tint={i}
                  style={{ width: compact ? 85 : 147, height: compact ? 94 : 104, borderRadius: 14 }}
                />
                <View style={{ flex: 1, gap: 5 }}>
                  <T f="s" size={13} color={accent}>
                    {date + ' · ' + entry.occasion}
                  </T>
                  <T f="s" size={compact ? 16 : 19} color={ink} lines={2}>
                    {look.title}
                  </T>
                  {!compact && (
                    <T size={14} color={muted} lines={1}>
                      {items.map((p) => p.name).join(' · ')}
                    </T>
                  )}
                </View>
              </Tap>
              <Round
                icon={Trash2}
                label={'Remove wear from ' + date + ' for ' + look.title}
                plain
                glyph={17}
                size={40}
                on={() => remove(entry)}
              />
            </View>
          )
        })}
      </View>
      {entries.length > limit && (
        <Action label="Show earlier outfits" secondary on={() => more(limit + 12)} />
      )}
    </View>
  )
}
