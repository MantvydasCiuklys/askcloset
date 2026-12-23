import React, { useState } from 'react'
import { View } from 'react-native'
import { CalendarMinus, StickyNote, WashingMachine } from 'lucide-react-native'
import { Collage } from './Outfit'
import { dayLabel, offset, upcoming } from './planDates'
import { partOf, type Data } from './stylist'
import { T, Tap, accent, center, lilac, muted, row, spread, tile } from './ui'
import { laundryNote } from './wear'

type Props = {
  data: Data
  today: string
  date: string
  select: (date: string) => void
  clear: (dates: string[]) => void
}

// What is still ahead, so nobody has to tap through the calendar to find it.
export function ComingUp({ data, today, date, select, clear }: Props) {
  const [all, showAll] = useState(false)
  const days = upcoming(data, today)
  // The open day already shows everything about itself.
  if (!days.some((d) => d.date !== date)) return null
  // A fifth day takes no more room than a link to it.
  const shown = days.length === 5 ? 5 : 4
  const rest = days.length - shown
  // A cancelled trip shouldn't take a tap for each of its days.
  const planned = days.filter((d) => d.look).map((d) => d.date)
  const clearable = planned.length > 2 && (all || rest <= 0)
  return (
    <View style={{ gap: 6 }}>
      <View style={[spread, { minHeight: 32, gap: 8 }]}>
        <T f="s" size={16} heading={2}>
          Coming up
        </T>
        {rest > 0 && (
          <Tap
            label={all ? 'Show fewer days' : 'Show all ' + days.length + ' days'}
            on={() => showAll(!all)}
            style={[center, { minHeight: 36 }]}
          >
            <T f="s" size={14} color={accent}>
              {all ? 'Show less' : '+' + rest + ' more'}
            </T>
          </Tap>
        )}
      </View>
      {(all ? days : days.slice(0, shown)).map(({ date: day, look, note }, i) => {
        const pieces = look ? partOf(data.items, look) : []
        const when = day === today ? 'Today' : day === offset(today, 1) ? 'Tomorrow' : dayLabel(day)
        const wash = laundryNote(pieces)
        const active = day === date
        return (
          <Tap
            key={day}
            label={[when, look?.title, note, wash].filter(Boolean).join(', ')}
            selected={active}
            on={() => select(day)}
            style={[
              row,
              { gap: 12, padding: 6, borderRadius: 16, backgroundColor: active ? lilac : undefined },
            ]}
            hover={active ? undefined : { backgroundColor: tile }}
          >
            {pieces.length ? (
              <Collage items={pieces} tint={i} style={{ width: 76, height: 56, borderRadius: 12 }} />
            ) : (
              <View style={[center, { width: 76, height: 56, borderRadius: 12, backgroundColor: tile }]}>
                <StickyNote size={19} color={accent} />
              </View>
            )}
            <View style={{ flex: 1, gap: 2 }}>
              <T f="s" size={13} color={accent}>
                {when}
              </T>
              <T f="m" size={15} lines={1}>
                {look?.title ?? note}
              </T>
              {!!(wash || (look && note)) && (
                <View style={[row, { gap: 5 }]}>
                  {!!wash && <WashingMachine size={13} color={accent} />}
                  <T
                    f={wash ? 'm' : 'r'}
                    size={13}
                    color={wash ? accent : muted}
                    lines={1}
                    style={{ flexShrink: 1 }}
                  >
                    {wash || note}
                  </T>
                </View>
              )}
            </View>
          </Tap>
        )
      })}
      {clearable && (
        <Tap
          label={`Clear ${planned.length} planned days`}
          on={() => clear(planned)}
          style={[row, { gap: 7, minHeight: 44, alignSelf: 'flex-start', paddingHorizontal: 6 }]}
        >
          <CalendarMinus size={16} color={muted} />
          <T f="m" size={14} color={muted}>
            Clear {planned.length} planned days
          </T>
        </Tap>
      )}
    </View>
  )
}
