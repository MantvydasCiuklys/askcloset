import React, { useMemo, useRef, useState } from 'react'
import { Platform, TextInput, View } from 'react-native'
import { ChevronDown } from 'lucide-react-native'
import { fieldKeyboard } from './fieldKeyboard'
import { euroCents } from './journal'
import { localDate, type Data, type Piece } from './stylist'
import {
  Action,
  Photo,
  Sheet,
  SheetFooter,
  T,
  accent,
  font,
  ink,
  muted,
  paper,
  row,
  tile,
  useUnsavedSheet,
} from './ui'
import { paidFor, wearStats } from './wear'

type Props = {
  data: Data
  items: Piece[]
  close: () => void
  save: (prices: Map<string, number>) => void
}

const step = 15

function ProtectPrices({ dirty }: { dirty: boolean }) {
  useUnsavedSheet(dirty, 'the prices you entered')
  return null
}

function PriceField({
  item,
  value,
  days,
  invalid,
  on,
  next,
  fieldRef,
}: {
  item: Piece
  value: string
  days: number
  invalid: boolean
  on: (value: string) => void
  next: () => void
  fieldRef: (node: TextInput | null) => void
}) {
  const [focused, focus] = useState(false)
  const border = invalid && !focused ? '#904530' : focused ? accent : '#d7d4da'
  return (
    <View style={[row, { gap: 12, minHeight: 60 }]}>
      <View style={{ width: 52, height: 56, padding: 5, borderRadius: 12, backgroundColor: tile }}>
        <Photo item={item} thumbnail />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T f="m" size={15} lines={2}>
          {item.name}
        </T>
        {days > 0 && (
          <T size={13} color={muted}>
            Worn {days === 1 ? 'once' : days === 2 ? 'twice' : days + ' days'}
          </T>
        )}
      </View>
      <TextInput
        ref={fieldRef}
        {...(Platform.OS === 'web' && { dataSet: { focusBorder: 'true' }, 'aria-invalid': invalid })}
        accessibilityLabel={'Price of ' + item.name + ' in euros'}
        value={value}
        onChangeText={on}
        placeholder="€"
        placeholderTextColor={muted}
        keyboardType={fieldKeyboard(true, Platform.OS)}
        selectionColor={accent}
        maxLength={12}
        onFocus={() => focus(true)}
        onBlur={() => focus(false)}
        onSubmitEditing={next}
        submitBehavior="submit"
        returnKeyType="next"
        style={{
          width: 96,
          minHeight: 46,
          fontFamily: font.r,
          fontSize: 16,
          color: ink,
          textAlign: 'right',
          borderRadius: 12,
          backgroundColor: paper,
          borderColor: border,
          borderWidth: focused ? 2 : 1,
          paddingHorizontal: focused ? 11 : 12,
          ...(Platform.OS === 'web' && { outlineWidth: 0 }),
        }}
      />
    </View>
  )
}

// Opening every piece to add its price takes too long, so ask for them together.
export function PriceListSheet({ data, items, close, save }: Props) {
  const [prices, change] = useState<Record<string, string>>({})
  const [limit, show] = useState(step)
  const fields = useRef<(TextInput | null)[]>([])
  // What is worn most says the most about its price. The order stays while typing.
  const { unpriced, wears } = useMemo(() => {
    const wears = wearStats(data.worn, localDate())
    const days = (p: Piece) => wears.get(p.id)?.days ?? 0
    const unpriced = items.filter((p) => paidFor(data, p.id) === undefined)
    return { unpriced: unpriced.sort((a, b) => days(b) - days(a)), wears }
  }, [data, items])
  const typed = Object.entries(prices).filter(([, text]) => text.trim())
  const valid = typed.flatMap(([id, text]) => {
    const cents = euroCents(text)
    return cents === undefined ? [] : [[id, cents] as const]
  })
  const wrong = typed.length - valid.length
  const more = unpriced.length - limit
  return (
    <Sheet title="Add prices" close={close} width={520}>
      <ProtectPrices dirty={typed.length > 0} />
      <T color={muted} size={14} style={{ lineHeight: 21 }}>
        Enter what you paid to see what each wear costs. Estimates are fine, and you can skip any piece.
      </T>
      <View style={{ gap: 10 }}>
        {unpriced.slice(0, limit).map((item, i) => (
          <PriceField
            key={item.id}
            item={item}
            value={prices[item.id] ?? ''}
            days={wears.get(item.id)?.days ?? 0}
            invalid={!!prices[item.id]?.trim() && euroCents(prices[item.id]) === undefined}
            on={(value) => change({ ...prices, [item.id]: value })}
            next={() => fields.current[i + 1]?.focus()}
            fieldRef={(node) => {
              fields.current[i] = node
            }}
          />
        ))}
      </View>
      {more > 0 && (
        <Action
          label={`Show ${Math.min(step, more)} more`}
          secondary
          icon={ChevronDown}
          on={() => show(limit + step)}
        />
      )}
      <SheetFooter>
        <View style={{ gap: 9 }}>
          {wrong > 0 && (
            <View accessibilityLiveRegion="polite">
              <T color="#904530" size={14}>
                Enter each price like 79 or 79.95.
              </T>
            </View>
          )}
          <Action
            label={
              valid.length === 1
                ? 'Save 1 price'
                : valid.length
                  ? `Save ${valid.length} prices`
                  : 'Save prices'
            }
            disabled={!valid.length || wrong > 0}
            on={() => save(new Map(valid))}
          />
        </View>
      </SheetFooter>
    </Sheet>
  )
}
