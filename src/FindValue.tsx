import React, { useMemo, useState } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { Check, Tag } from 'lucide-react-native'
import { Budget } from './FindActions'
import { euro, type budgetNote } from './journal'
import { wearStats } from './wear'
import { localDate, type Data, type Piece } from './stylist'
import { perWear, wearEstimate } from './wearEstimate'
import {
  Action,
  Field,
  Photo,
  Sheet,
  SheetFooter,
  T,
  Tap,
  accent,
  center,
  ink,
  lilac,
  line,
  muted,
  row,
  spread,
  useUnsavedSheet,
} from './ui'

type Props = {
  piece: Piece
  price?: number
  wears?: number
  similar?: Piece
  history?: Data['worn']
  budget?: (price: number) => ReturnType<typeof budgetNote>
  apply: (price?: number, wears?: number) => void
  close: () => void
}
export function FindValue(props: Props) {
  const { height } = useWindowDimensions()
  return (
    <Sheet title="Cost per wear" close={props.close} width={height < 510 ? 740 : 504}>
      <Estimate {...props} />
    </Sheet>
  )
}

// The shopper supplies both inputs. Offer logged days only for a comparable
// personal piece. A possible outfit is never counted as a wear.
function Estimate({ piece, price, wears: initial, similar, history, budget, apply, close }: Props) {
  const { width, height } = useWindowDimensions()
  const short = height < 510
  const across = short && width >= 545
  const tiny = width < 365 || across
  const amount = price === undefined ? '' : (price / 100).toFixed(2)
  const [text, setPrice] = useState(amount)
  const [times, setTimes] = useState(initial?.toString() ?? '')
  const estimate = wearEstimate(text, times)
  const { cents, wears, error } = estimate
  const note = cents === undefined ? undefined : budget?.(cents)
  const today = localDate()
  const actual = useMemo(
    () => (similar ? wearStats(history, today).get(similar.id)?.days : undefined),
    [similar, history, today],
  )
  const removing = price !== undefined && !text.trim()
  const dirty = text.trim() !== amount || times.trim() !== (initial?.toString() ?? '')
  useUnsavedSheet(dirty, 'your price and wear estimate')
  const submit = () => {
    if (error || (cents === undefined && !removing)) return
    if (!dirty) close()
    else apply(cents, cents === undefined ? undefined : wears)
  }
  const summary = (
    <View
      style={[
        row,
        {
          gap: tiny ? 10 : 16,
          backgroundColor: lilac,
          padding: tiny || short ? 12 : 16,
          borderRadius: 18,
        },
      ]}
    >
      <View style={{ width: tiny || short ? 59 : 82, height: tiny || short ? 70 : 94 }}>
        <Photo item={piece} shadow />
      </View>
      <View style={{ flex: 1, gap: 5 }} accessibilityLiveRegion="polite">
        <T size={14} color={muted} f="m" lines={2}>
          {piece.name}
        </T>
        {estimate.amount ? (
          <>
            <View style={[row, { gap: 6, alignItems: 'baseline', flexWrap: 'wrap' }]}>
              <T size={tiny || short ? 25 : 32} f="h" color={ink}>
                {estimate.amount}
              </T>
              <T color={accent} f="s" size={14}>
                per wear
              </T>
            </View>
            <T size={13} color={muted}>
              {euro(cents!)} over {wears} {wears === 1 ? 'wear' : 'wears'}
            </T>
          </>
        ) : (
          <T f="s" size={tiny ? 16 : 18} style={{ lineHeight: tiny ? 21 : 24 }}>
            {removing ? 'Remove this price?' : 'How often would you wear it?'}
          </T>
        )}
      </View>
    </View>
  )
  const fields = (
    <View style={{ gap: 10 }}>
      <View style={[row, { gap: 12 }]}>
        <View style={{ flex: 1 }}>
          <Field
            label="Price (€)"
            value={text}
            on={setPrice}
            numeric
            text="49.95"
            maxLength={14}
            submit={submit}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Field
            label="Expected wears"
            value={times}
            on={setTimes}
            numeric="integer"
            text="Optional"
            maxLength={6}
            submit={submit}
          />
        </View>
      </View>
      {!!error && (
        <View accessibilityLiveRegion="polite">
          <T color="#904530" size={14}>
            {error}
          </T>
        </View>
      )}
      {note && <Budget {...note} />}
    </View>
  )
  const ranges = (
    <View style={{ gap: 10 }}>
      <T size={14} f="s">
        Compare wear estimates
      </T>
      <View style={[row, { gap: tiny ? 6 : 9 }]}>
        {[5, 10, 20, 50].map((n) => {
          const active = wears === n
          const color = active ? 'white' : ink
          const cost = cents === undefined ? undefined : perWear(cents, n)
          return (
            <Tap
              label={n + ' wears' + (cost ? ', ' + cost + ' per wear' : '')}
              selected={active}
              key={n}
              on={() => setTimes(active ? '' : String(n))}
              style={[
                center,
                {
                  flex: 1,
                  borderRadius: 13,
                  minHeight: 52,
                  backgroundColor: active ? ink : 'white',
                  borderWidth: 1,
                  borderColor: active ? ink : line,
                  paddingVertical: 9,
                  gap: 4,
                },
              ]}
            >
              <T size={15} f="s" color={color}>
                {n}×
              </T>
              {cost && (
                <T
                  f="m"
                  size={tiny ? 12 : 13}
                  color={active ? 'white' : muted}
                  style={{ textAlign: 'center' }}
                >
                  {cost}
                </T>
              )}
            </Tap>
          )
        })}
      </View>
      {!!actual && !!similar && (
        <Tap
          label={'Use ' + actual + ' logged days'}
          on={() => setTimes(String(actual))}
          style={[spread, { minHeight: 46, gap: 12 }]}
        >
          <T color={muted} size={14} style={{ flex: 1, lineHeight: 20 }}>
            {similar.name} · {actual} {actual === 1 ? 'day' : 'days'} logged
          </T>
          <T size={14} f="s" color={accent}>
            Use {actual} →
          </T>
        </Tap>
      )}
    </View>
  )
  const hint = (
    <T color={muted} size={across ? 13 : 14} style={{ lineHeight: across ? 18 : 20 }}>
      Kept for this check. Save the find to keep its price.
    </T>
  )
  return (
    <>
      {across ? (
        <View style={[row, { alignItems: 'flex-start', gap: 16 }]}>
          <View style={{ flex: 1, gap: 12 }}>
            {summary}
            {hint}
          </View>
          <View style={{ flex: 1.26, gap: 12 }}>
            {fields}
            {ranges}
          </View>
        </View>
      ) : (
        <>
          {summary}
          {fields}
          {ranges}
          {hint}
        </>
      )}
      <SheetFooter>
        <Action
          label={
            removing ? 'Remove price' : !dirty && price !== undefined ? 'Done' : 'Use this estimate'
          }
          icon={removing ? Tag : Check}
          on={submit}
          disabled={!!error || (cents === undefined && !removing)}
        />
      </SheetFooter>
    </>
  )
}
