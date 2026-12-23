import { OutfitCardButton } from './OutfitCardButton'
import React, { useState } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { CalendarPlus, Heart, Pencil, Plus, Repeat2, WashingMachine } from 'lucide-react-native'
import { fabricLabel } from './fabric'
import { NameOutfitSheet } from './NameOutfit'
import { Collage } from './Outfit'
import { completeOutfit } from './outfitBase'
import { dayLabel } from './planDates'
import { isPersonal, keyFor, partOf, type Data, type Look, type Piece } from './stylist'
import { outfitWears, wearDate } from './wear'
import { WearAction } from './WearHistory'
import {
  Action,
  Photo,
  Round,
  SheetFooter,
  T,
  Tap,
  accent,
  lilac,
  muted,
  row,
  spread,
  tile,
  useUnsavedSheet,
} from './ui'

type Props = {
  data: Data
  look: Look
  today: string
  picking?: string
  planned?: { day: string; original: Look }
  inspect: (item: Piece) => void
  swap: (item: Piece) => void
  undo: (look: Look) => void
  wear: (look: Look, day?: string) => void
  wash: (look: Look) => void
  edit: () => void
  rename: (name: string) => void
  save: (look: Look) => void
  plan: () => void
  confirm: (date: string, look: Look) => void
}

// With room beside it, the picture shares the sheet with the pieces, so every action is in view.
export const lookSplits = (width: number, height: number) =>
  width >= 720 || (width >= 560 && height < 500)

// Helps to avoid the same outfit twice in a row with the same people.
function LastWorn({ data, look, today }: Pick<Props, 'data' | 'look' | 'today'>) {
  const { days, latest } = outfitWears(data, look, today)
  // A first wear today is already on the button below.
  if (!latest || (days === 1 && latest === today)) return null
  const { relative, calendar } = wearDate(latest, today)
  const last = relative ? relative.toLowerCase() : 'on ' + calendar
  return (
    <T size={14} color={muted}>
      {days === 1
        ? 'Worn once, ' + last
        : `Worn ${days === 2 ? 'twice' : days + ' times'}, last ${last}`}
    </T>
  )
}

export function LookDetails({
  data,
  look,
  today,
  picking,
  planned,
  inspect,
  swap,
  undo,
  wear,
  wash,
  edit,
  rename,
  save,
  plan,
  confirm,
}: Props) {
  const { width: w, height: h } = useWindowDimensions()
  const [naming, name] = useState(false)
  const pieces = partOf(data.items, look)
  const existing = planned && data.plan[planned.day]
  const replacement = !!planned && !!existing && keyFor(existing) !== keyFor(planned.original)
  const swapped = !!planned && keyFor(planned.original) !== keyFor(look)
  const preview = swapped || replacement
  const canSchedule = pieces.length === look.ids.length && completeOutfit(pieces)
  // Yesterday's clothes are often in the wash. Only a plan still ahead needs a swap.
  const past = !!planned && !!existing && !preview && planned.day < today
  const dirty = past ? [] : pieces.filter((p) => p.laundry)
  const rows = dirty.length ? [...dirty, ...pieces.filter((p) => !p.laundry)] : pieces
  const update = planned && (preview || !existing)
  const saved = data.saved.some((s) => keyFor(s) === keyFor(look))
  const guard = useUnsavedSheet(swapped, 'your unsaved swaps')
  const compact = h < 640
  const narrow = w < 365
  const target = update && planned ? planned.day : picking
  const direct = !!target && (update || !data.plan[target])
  const action = !canSchedule
    ? 'Finish this look'
    : replacement
      ? 'Replace sample'
      : target
        ? (update && existing ? 'Update ' : 'Plan for ') + dayLabel(target)
        : planned
          ? 'Plan another day'
          : 'Plan outfit'
  const split = lookSplits(w, h)
  const canWear = !picking && !swapped && (!planned || past || planned.day === today)
  const wearing = canWear && (
    <WearAction data={data} look={look} onWear={wear} wash={wash} day={planned?.day} narrow={split} />
  )
  const shape = split ? (h < 500 ? 1.7 : 1.05) : compact ? 2.45 : 1.75
  return (
    <>
      <View style={split ? { flexDirection: 'row', gap: 20 } : { gap: h < 510 ? 13 : 18 }}>
        <View style={{ gap: 14, ...(split && { width: '42%' as const }) }}>
          <Collage items={pieces} style={{ aspectRatio: shape, width: '100%', borderRadius: 18 }}>
            <OutfitCardButton
              source={{
                items: pieces,
                occasion: look.occasion,
                sample: pieces.some((p) => !isPersonal(p)),
              }}
              inset={compact ? 6 : 10}
            />
          </Collage>
          <LastWorn data={data} look={look} today={today} />
          {split && wearing}
        </View>
        <View style={{ gap: compact ? 5 : 12, ...(split && { flex: 1 }) }}>
          {dirty.length > 0 && (
            <View accessibilityLiveRegion="polite">
              <T size={14} color={muted} style={{ lineHeight: 20 }}>
                {dirty.length === 1 ? 'Swap this piece' : 'Swap these ' + dirty.length + ' pieces'} or
                open {dirty.length === 1 ? 'it' : 'each one'} to mark it clean.
              </T>
            </View>
          )}
          {rows.map((p) => (
            <View key={p.id} style={[row, { gap: 10 }]}>
              <Tap
                label={p.name}
                on={() => guard(() => inspect(p))}
                style={[row, { flex: 1, gap: narrow ? 8 : 12, minHeight: 52 }]}
              >
                <View
                  style={{
                    width: compact ? 46 : 53,
                    aspectRatio: 1,
                    padding: 5,
                    backgroundColor: tile,
                    borderRadius: 10,
                  }}
                >
                  <Photo item={p} />
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <T f="s" size={narrow ? 14 : 15} lines={2}>
                    {p.name}
                  </T>
                  {p.laundry ? (
                    <View style={[row, { gap: 5 }]}>
                      <WashingMachine size={14} color={accent} />
                      <T color={accent} f="m" size={13}>
                        In laundry
                      </T>
                    </View>
                  ) : (
                    <T size={13} color={muted} lines={1}>
                      {fabricLabel(p) || p.category}
                    </T>
                  )}
                </View>
              </Tap>
              {p.laundry ? (
                <Tap
                  label={'Swap ' + p.name}
                  on={() => swap(p)}
                  style={[
                    row,
                    {
                      paddingHorizontal: narrow ? 10 : 14,
                      gap: 6,
                      backgroundColor: lilac,
                      borderRadius: 14,
                      minHeight: 44,
                    },
                  ]}
                >
                  <Repeat2 size={17} color={accent} />
                  <T f="s" size={14} color={accent}>
                    Swap
                  </T>
                </Tap>
              ) : (
                <Round label={'Swap ' + p.name} on={() => swap(p)} icon={Repeat2} size={44} />
              )}
            </View>
          ))}
          {!picking && !past && (
            <View style={[row, { flexWrap: 'wrap', columnGap: 22 }]}>
              <Tap
                label="Add or remove pieces"
                on={edit}
                style={[row, { minHeight: 44, gap: 8, borderRadius: 10 }]}
              >
                <Plus size={17} color={accent} />
                <T f="s" size={14} color={accent}>
                  Add or remove pieces
                </T>
              </Tap>
              {(saved || (!!existing && !preview)) && (
                <Tap
                  label="Rename outfit"
                  on={() => name(true)}
                  style={[row, { minHeight: 44, gap: 8, borderRadius: 10 }]}
                >
                  <Pencil size={16} color={accent} />
                  <T f="s" size={14} color={accent}>
                    Rename
                  </T>
                </Tap>
              )}
            </View>
          )}
        </View>
      </View>
      {!split && wearing}
      {naming && (
        <NameOutfitSheet
          look={look}
          close={() => name(false)}
          save={(next) => {
            name(false)
            rename(next)
          }}
        />
      )}
      <SheetFooter>
        <View style={{ gap: 8 }}>
          {!!planned && (
            <View style={[spread, { gap: 6 }]}>
              <T f="s" size={14} color={muted} style={{ flexShrink: 1 }}>
                {dayLabel(planned.day)} · {preview ? 'Preview' : existing ? 'Planned' : 'Suggested'}
              </T>
              {swapped && (
                <Tap
                  label="Undo swaps"
                  on={() => undo(planned.original)}
                  style={[row, { minHeight: 40 }]}
                >
                  <T f="s" size={14} color={accent}>
                    Undo swaps
                  </T>
                </Tap>
              )}
            </View>
          )}
          <View style={[row, { gap: 10 }]}>
            <Action
              label={action}
              icon={narrow ? undefined : CalendarPlus}
              secondary={!!planned && !update}
              on={() => (canSchedule && direct && target ? confirm(target, look) : plan())}
              style={{ flex: 1, paddingHorizontal: 8 }}
            />
            <Round
              label={saved ? 'Remove from saved' : 'Save outfit'}
              icon={Heart}
              active={saved}
              fill
              size={48}
              on={() => save(look)}
            />
          </View>
        </View>
      </SheetFooter>
    </>
  )
}
