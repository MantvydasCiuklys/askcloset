import React, { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Platform,
  Pressable,
  type PressableStateCallbackType,
  View,
  useWindowDimensions,
} from 'react-native'
import { ChevronLeft, ChevronRight } from 'lucide-react-native'
import { monthGrid, navigateDay, shiftDay, shiftMonth } from './calendarDays'
import { localDate, type Data } from './stylist'
import { Round, T, accent, center, ink, lilac, muted, paper, row, spread, tile } from './ui'

type Props = {
  data: Pick<Data, 'plan' | 'worn' | 'notes'>
  selected: string
  on: (day: string) => void
  onMonthChange?: (month: string) => void
  maxHeight?: number
  duration?: number
  // Days after this one can be browsed but not chosen.
  latest?: string
}

const web = Platform.OS === 'web'

// One mark a day: an accent dot for a plan, a green bar for what was worn, and an
// amber dot for a note on a day that has neither. The bar differs without its color.
export function dayMark(data: Props['data'], date: string, worn: boolean, active: boolean) {
  const planned = !!data.plan[date]
  const note = !!data.notes?.[date]
  return {
    bar: worn && !planned,
    color: planned ? (active ? '#d9c2ff' : accent) : worn ? '#2f9a72' : note ? '#d08a1d' : undefined,
    label: [planned ? 'outfit planned' : worn && 'outfit worn', note && 'has a note']
      .filter(Boolean)
      .join(', '),
  }
}
const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export function Calendar({ data, selected, on, onMonthChange, maxHeight, duration = 1, latest }: Props) {
  // Browsing never changes the plan. Only activating a date changes the selection.
  const [cursor, move] = useState(selected)
  const target = useRef<View>(null)
  const follow = useRef(false)
  const month = cursor.slice(0, 7)
  const { title, weeks } = useMemo(() => monthGrid(month), [month])
  const today = localDate()
  const wornDays = useMemo(() => new Set(data.worn?.map((entry) => entry.date)), [data.worn])
  const end = shiftDay(selected, duration - 1)

  useLayoutEffect(() => move(selected), [selected])
  useLayoutEffect(() => onMonthChange?.(month), [month, onMonthChange])
  useLayoutEffect(() => {
    if (follow.current) {
      follow.current = false
      target.current?.focus()
    }
  }, [cursor])

  function navigate(event: React.KeyboardEvent, date: string) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const next = navigateDay(date, event.key, event.shiftKey)
    if (!next) return
    event.preventDefault()
    if (next === cursor || (latest && next > latest)) return
    follow.current = true
    move(next)
  }

  const { width, height, fontScale } = useWindowDimensions()
  const [available, measure] = useState(0)
  const cell = Math.floor((available || Math.min(width - 32, 430)) / 7)
  const room = maxHeight ?? height - 94
  const dense = room < weeks.length * 44 + 76
  const compact = room < weeks.length * 32 + 62
  const gap = compact ? 1 : dense ? 3 : 7
  const arrow = compact ? 36 : dense ? 40 : 44
  const lineHeight = compact ? 14 : dense ? 16 : 18
  const daySize = Math.max(
    12,
    Math.min(compact ? 14 : dense ? 15 : 16, Math.floor((cell - 5) / (1.3 * fontScale))),
  )
  const dayHeight = Math.max(
    compact ? 29 : 32,
    Math.ceil(daySize * fontScale * 1.25) + 10,
    Math.min(44, Math.floor((room - arrow - lineHeight - 2 * gap) / weeks.length)),
  )
  const diameter = Math.min(dayHeight - 3, cell - 3, Math.max(39, daySize * fontScale * 1.5))
  const shortLabels = cell < 35 * fontScale

  return (
    <View onLayout={(e) => measure(e.nativeEvent.layout.width)}>
      <View style={spread}>
        <Round
          icon={ChevronLeft}
          label="Previous month"
          on={() => move(shiftMonth(cursor, -1))}
          size={arrow}
        />
        <View accessibilityLiveRegion="polite" style={{ flex: 1 }}>
          <T f="s" size={dense ? 16 : 17} style={{ textAlign: 'center' }}>
            {title}
          </T>
        </View>
        <Round
          icon={ChevronRight}
          label="Next month"
          on={() => move(shiftMonth(cursor, 1))}
          size={arrow}
        />
      </View>
      <View
        role={web ? 'grid' : undefined}
        accessibilityLabel={
          web
            ? title + ' calendar. Use arrow keys to browse. Press Enter or Space to select.'
            : undefined
        }
      >
        <View role={web ? 'row' : undefined} style={[row, { paddingVertical: gap }]}>
          {weekdays.map((name) => (
            <View
              key={name}
              role={web ? 'columnheader' : undefined}
              accessibilityLabel={name}
              style={{ flex: 1 }}
            >
              <T
                f="m"
                size={compact ? 12 : 13}
                color={muted}
                style={{ textAlign: 'center', lineHeight }}
              >
                {name.slice(0, shortLabels ? 2 : 3)}
              </T>
            </View>
          ))}
        </View>
        {weeks.map((week, i) => (
          <View key={i} role={web ? 'row' : undefined} style={row}>
            {week.map((date, j) => {
              const value = date?.value
              const active = value === selected
              const current = value === today
              const mark = value ? dayMark(data, value, wornDays.has(value), active) : undefined
              const late = !!value && !!latest && value > latest
              const inRange = value && value > selected && value <= end
              const label = [
                date?.label,
                current && 'today',
                active && 'selected',
                active && duration > 1 && 'start of ' + duration + ' days',
                inRange && 'in selected range',
                mark?.label,
              ]
                .filter(Boolean)
                .join(', ')
              const day = date && value && (
                <Pressable
                  ref={value === cursor ? target : undefined}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={web ? undefined : { selected: active, disabled: late }}
                  disabled={late}
                  {...(web && {
                    tabIndex: value === cursor ? 0 : -1,
                    'aria-current': current ? 'date' : undefined,
                    'aria-pressed': active,
                    dataSet: { date: value },
                    onKeyDown: (event: React.KeyboardEvent) => navigate(event, value),
                    onFocus: () => move(value),
                  })}
                  onPress={() => {
                    move(value)
                    on(value)
                  }}
                  style={[
                    center,
                    { width: '100%', height: dayHeight, borderRadius: 10, outlineOffset: -2 },
                  ]}
                >
                  {({ pressed, hovered }: PressableStateCallbackType & { hovered?: boolean }) => (
                    <View
                      style={[
                        center,
                        {
                          width: diameter,
                          height: diameter,
                          borderRadius: diameter / 2,
                          backgroundColor: active
                            ? ink
                            : inRange
                              ? lilac
                              : pressed || hovered
                                ? tile
                                : 'transparent',
                          borderColor: current ? accent : 'transparent',
                          borderWidth: current ? 1.5 : 0,
                        },
                      ]}
                    >
                      <T
                        f={active || current ? 's' : 'm'}
                        size={daySize}
                        color={active ? paper : current ? accent : late ? '#a5a1a8' : ink}
                        style={{ paddingBottom: mark?.color ? 3 : 0 }}
                      >
                        {date.day}
                      </T>
                      {!!mark?.color && (
                        <View
                          style={{
                            position: 'absolute',
                            bottom: dense ? 2 : 3,
                            height: dense ? 4 : 5,
                            width: mark.bar ? (dense ? 9 : 12) : dense ? 4 : 5,
                            borderRadius: 5,
                            backgroundColor: mark.color,
                          }}
                        />
                      )}
                    </View>
                  )}
                </Pressable>
              )
              // React Native has no gridcell role. Keep each web button inside
              // its date cell, with seven equal-width columns on both platforms.
              return web ? (
                <div
                  key={j}
                  role="gridcell"
                  aria-selected={value ? active : undefined}
                  style={{ flex: 1, minWidth: 0 }}
                >
                  {day}
                </div>
              ) : (
                <View key={j} style={{ flex: 1 }}>
                  {day}
                </View>
              )
            })}
          </View>
        ))}
      </View>
    </View>
  )
}
