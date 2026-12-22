import React, { useState } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { CalendarPlus } from 'lucide-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Calendar } from './Collection'
import { Collage } from './Outfit'
import { partOf, type Data, type Look } from './stylist'
import { dayLabel, shortDate, initialPlanDate, targetStatus } from './planDates'
import { Action, Sheet, SheetFooter, T, muted, row } from './ui'

type Props = {
  data: Data
  look: Look
  today: string
  target?: string
  another?: string
  // The day this outfit moves away from.
  from?: string
  close: () => void
  save: (day: string) => void
}

// The tentative date belongs to this sheet. Closing discards it without
// touching a separate invitation to choose an outfit for a particular day.
export function PlanOutfit({ data, look, today, target, another, from, close, save }: Props) {
  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const room = height - insets.top - insets.bottom
  const dense = room < 680
  const sideways = room < 510 && width >= 545
  const [picked, choose] = useState<string>()
  const date = picked ?? target ?? initialPlanDate(data.plan, look, today, from ?? another)
  const [month, browse] = useState(date.slice(0, 7))
  const status = targetStatus(data.plan, look, date, month)
  const explanation =
    status === 'replace'
      ? from
        ? 'Swaps days with “' + data.plan[date].title + '”.'
        : 'Replaces “' + data.plan[date].title + '”.'
      : status === 'same'
        ? 'This outfit is already planned for that day.'
        : date < today && status !== 'choose'
          ? 'You’ve selected a past date.'
          : ''
  const verb =
    status === 'replace' ? (from ? 'Swap with ' : 'Replace ') : from ? 'Move to ' : 'Plan for '
  const summary = (
    <View style={[sideways ? { alignItems: 'center' as const } : row, { gap: dense ? 9 : 15 }]}>
      <Collage
        items={partOf(data.items, look)}
        style={{
          width: sideways ? '100%' : dense ? 61 : 103,
          height: sideways ? (room < 350 ? 74 : 92) : dense ? 50 : 76,
          borderRadius: 12,
        }}
      />
      <T f="h" size={dense ? 18 : 21} lines={2} style={sideways ? { textAlign: 'center' } : { flex: 1 }}>
        {look.title}
      </T>
    </View>
  )
  const action = (
    <View style={{ gap: 6 }}>
      {!!explanation && (
        <View accessibilityLiveRegion="polite">
          <T size={14} color={muted} lines={2}>
            {explanation}
          </T>
        </View>
      )}
      <Action
        icon={sideways ? undefined : CalendarPlus}
        caption={sideways && status !== 'choose' ? verb + shortDate(date) : undefined}
        style={sideways ? { height: 44, paddingHorizontal: 5 } : undefined}
        label={status === 'choose' ? 'Choose a day' : verb + dayLabel(date)}
        disabled={status === 'choose' || status === 'same'}
        on={() => {
          if (status === 'open' || status === 'replace') save(date)
        }}
      />
    </View>
  )
  return (
    <Sheet title={from ? 'Move outfit' : 'Plan outfit'} close={close} width={sideways ? 664 : 478}>
      <View style={{ flexDirection: sideways ? 'row' : 'column', gap: dense ? 9 : 18 }}>
        {sideways ? (
          <View style={{ width: '35%', paddingHorizontal: 6, justifyContent: 'center', gap: 10 }}>
            {summary}
            {action}
          </View>
        ) : (
          summary
        )}
        <View style={sideways ? { flex: 1 } : undefined}>
          <Calendar
            data={data}
            selected={date}
            on={choose}
            onMonthChange={browse}
            maxHeight={room - (sideways ? 94 : dense ? 293 : 340)}
          />
        </View>
      </View>
      {!sideways && <SheetFooter>{action}</SheetFooter>}
    </Sheet>
  )
}
