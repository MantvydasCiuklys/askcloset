import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ScrollView, View, useWindowDimensions, type ViewStyle } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  CalendarDays,
  CalendarMinus,
  CalendarSync,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CloudSun,
  LockKeyhole,
  Luggage,
  RefreshCw,
  RotateCcw,
  Share2,
  Shirt,
  Sparkles,
  Undo2,
  WashingMachine,
} from 'lucide-react-native'
import { dateOf, format, longDate, shortDate, weekday, offset, daysFrom, longestTrip } from './planDates'
import { distinctOutfits, previewWardrobe, type PlanChange } from './planChanges'
import { includesDay, packingText, tripWeather, validTrip, type Trip, type DateRange } from './packing'
import { PackingExtras } from './PackingExtras'
import { PastDay } from './PastDay'
import { shareText } from './shareText'
import { Calendar, dayMark } from './Calendar'
import { ComingUp } from './ComingUp'
import { DayNote } from './DayNote'
import { Collage } from './Outfit'
import { PlanOutfit } from './PlanOutfit'
import {
  categories,
  isPersonal,
  localDate,
  occasions,
  partOf,
  stylingItems,
  wardrobeGap,
  type Category,
  type Data,
  type Look,
  type Occasion,
  type Weather,
} from './stylist'
import { WearAction } from './WearHistory'
import { nearbyCity, weatherFor } from './weatherStatus'
import { defaultOccasion, planWeek, refreshDay, type WeekDay, type WeekPlan } from './weekPlan'
import {
  Action,
  Choice,
  Field,
  Photo,
  Round,
  Sheet,
  SheetFooter,
  SheetStep,
  Sky,
  T,
  Tap,
  accent,
  center,
  ink,
  lilac,
  line,
  muted,
  paper,
  row,
  spread,
  tile,
} from './ui'

type Forecast = Record<string, Weather>
type Props = {
  data: Data
  today: string
  initialDate?: string
  open: (look: Look, date: string) => void
  backToTop: () => void
  view: (look: Look) => void
  generate: (date: string) => void
  remove: (date: string) => void
  clear: (dates: string[]) => void
  move: (from: string, to: string) => void
  save: (change: PlanChange) => void
  wear: (look: Look, day?: string) => void
  annotate: (date: string, note: string) => void
  onPacking: (packing: Data['packing']) => void
  markClean: (id: string) => void
  add?: () => void
  basics?: (category?: Category) => void
  wardrobe?: () => void
  forecast?: (city: string) => Promise<Forecast>
}

const rangeLabel = (start: string, count: number) => {
  if (count === 1) return shortDate(start)
  const end = offset(start, count - 1)
  return (
    shortDate(start) +
    ' – ' +
    (start.slice(0, 7) === end.slice(0, 7) ? dateOf(end).getDate() : shortDate(end))
  )
}
const countLabel = (n: number, noun: string) => n + ' ' + noun + (n === 1 ? '' : 's')
const panel: ViewStyle = { borderRadius: 22, borderWidth: 1, borderColor: line }
const link: ViewStyle = { ...row, gap: 6, minHeight: 40 }
const shortPlanner = (width: number, height: number) =>
  height < (width >= 600 && width < 880 ? 640 : 550)

function WeekStrip({
  data,
  date,
  select,
  duration = 1,
}: {
  data: Data
  date: string
  select: (date: string) => void
  duration?: number
}) {
  const [calendar, showCalendar] = useState(false)
  const { width, height } = useWindowDimensions()
  const tight = shortPlanner(width, height) && width >= 460 && width < 560
  const monday = offset(date, -((dateOf(date).getDay() + 6) % 7))
  const end = offset(date, duration - 1)
  const today = localDate()
  const wornOn = (d: string) => data.worn?.some((entry) => entry.date === d)
  return (
    <View style={{ gap: 8 }}>
      <View style={spread}>
        <Round label="Previous week" icon={ChevronLeft} size={36} on={() => select(offset(date, -7))} />
        <Tap
          label={format(date, { month: 'long', year: 'numeric' }) + ', choose date'}
          on={() => showCalendar(true)}
          style={link}
        >
          <T f="s" size={16}>
            {format(date, { month: tight ? 'short' : 'long', year: 'numeric' })}
          </T>
          <ChevronDown size={16} color={ink} />
        </Tap>
        <Round label="Next week" icon={ChevronRight} size={36} on={() => select(offset(date, 7))} />
      </View>
      <View style={[row, { gap: 3 }]}>
        {daysFrom(monday, 7).map((d) => {
          const active = date === d
          const highlight = duration > 1 ? d > date && d <= end : d === today
          const mark = dayMark(data, d, !!wornOn(d), active)
          return (
            <Tap
              key={d}
              label={longDate(d) + (mark.label && ', ' + mark.label)}
              selected={active}
              on={() => select(d)}
              style={[
                center,
                {
                  flex: 1,
                  gap: 4,
                  paddingTop: 7,
                  paddingBottom: 13,
                  borderRadius: 14,
                  backgroundColor: active ? ink : highlight ? lilac : paper,
                },
              ]}
            >
              <T f="m" size={12} color={active ? paper : muted}>
                {weekday(d)}
              </T>
              <T f="s" size={16} color={active ? paper : ink}>
                {dateOf(d).getDate()}
              </T>
              {!!mark.color && (
                <View
                  style={{
                    position: 'absolute',
                    bottom: 5,
                    width: mark.bar ? 12 : 5,
                    height: 5,
                    borderRadius: 5,
                    backgroundColor: mark.color,
                  }}
                />
              )}
            </Tap>
          )
        })}
      </View>
      {calendar && (
        <Sheet title="Choose date" close={() => showCalendar(false)}>
          <Calendar
            data={data}
            selected={date}
            duration={duration}
            on={(d) => {
              select(d)
              showCalendar(false)
            }}
          />
        </Sheet>
      )}
    </View>
  )
}

function PlannerPrompt({
  data,
  existing,
  hint,
  add,
  basics,
  wardrobe,
  close,
  remove,
  repair,
}: Pick<Props, 'data' | 'add' | 'basics' | 'wardrobe'> & {
  existing: boolean
  repair?: () => void
  hint?: string
  close?: () => void
  remove?: React.ReactNode
}) {
  const { width, height } = useWindowDimensions()
  const short = shortPlanner(width, height)
  const minimal = height < 355 || (width < 530 && height < 465)
  const small = width < 600 || short
  const pieces = stylingItems(data.items)
  const dirty = pieces.some((p) => p.laundry)
  // A piece in the wash is still owned. Suggest only categories that are missing.
  const owned = dirty ? pieces.map((p) => ({ ...p, laundry: false })) : pieces
  const gap = wardrobeGap(owned)
  const laundry = dirty && (!gap || pieces.every((p) => p.laundry))
  const check = !!wardrobe && (existing || laundry)
  const example = !!pieces.length && !isPersonal(pieces[0])
  const action = !example && gap?.action
  let title = 'Build a look'
  let body = 'Pick a dress and shoes, or a top, bottoms and shoes.'
  if (existing) {
    title = repair ? 'Plan needs a swap' : 'Check your plan'
    body = hint ?? 'Check the items in your planned outfit.'
  } else if (laundry) {
    title = 'Check the laundry'
    body = 'Mark pieces clean to use them in your plans.'
  } else if (action && basics) {
    title = 'Finish this look'
    body =
      small && !minimal
        ? 'Pick pieces you own.\nNo photos needed.'
        : 'Pick pieces you own. No photos needed.'
  } else if (!example && pieces.length) {
    body = gap?.hint ?? hint ?? body
  }
  const preview: Data['items'] = []
  if (!check && !example && !minimal) {
    for (const item of pieces) {
      if (item.laundry || preview.some((p) => p.category === item.category)) continue
      preview.push(item)
      if (preview.length === 2) break
    }
  }
  const Icon = laundry ? WashingMachine : Shirt
  const label = repair
    ? 'Review and swap'
    : check
      ? 'View wardrobe'
      : action || (basics ? 'Pick basics' : 'Add clothes')
  const frame = { width: small ? 70 : 106, height: small ? 64 : 86, borderRadius: 13 }
  return (
    <View
      style={{
        backgroundColor: tile,
        borderRadius: 18,
        gap: short ? 9 : 14,
        padding: short ? 10 : small ? 14 : 20,
      }}
    >
      <View style={[row, { gap: small ? 12 : 16 }]}>
        {!minimal &&
          (preview.length === 1 ? (
            <View style={[frame, { padding: 8, backgroundColor: lilac }]}>
              <Photo item={preview[0]} shadow />
            </View>
          ) : preview.length ? (
            <Collage items={preview} style={frame} />
          ) : (
            <View
              style={[
                center,
                { width: small ? 50 : 64, aspectRatio: 1, borderRadius: 32, backgroundColor: lilac },
              ]}
            >
              <Icon size={small ? 23 : 28} strokeWidth={1.7} color={accent} />
            </View>
          ))}
        <View style={{ flex: 1, gap: 4 }}>
          {!minimal && (
            <T f="h" size={small ? 20 : 25}>
              {title}
            </T>
          )}
          <T color={muted} size={small ? 14 : 15} style={{ lineHeight: short ? 18 : 20 }}>
            {body}
          </T>
        </View>
      </View>
      <View style={[row, { gap: 8 }]}>
        <Action
          label={label}
          style={{ flex: 1, height: short ? 42 : small ? 44 : 48, paddingHorizontal: short ? 8 : 17 }}
          on={() => {
            close?.()
            if (repair) repair()
            else if (check) wardrobe()
            else if (basics) basics(example ? undefined : gap?.category)
            else add?.()
          }}
        />
        {remove}
      </View>
    </View>
  )
}

export function WeekPlanner({
  data: current,
  markClean,
  today,
  initialDate,
  onPacking,
  open,
  backToTop,
  view: viewLook,
  generate,
  remove,
  clear,
  move,
  wear,
  annotate,
  save,
  add,
  basics,
  wardrobe,
  forecast,
}: Props) {
  const { width, height } = useWindowDimensions()
  const small = width < 600
  // Checking a suitcase item must not regenerate the week and undo a manual refresh.
  const {
    items,
    plan,
    notes,
    saved: favoriteLooks,
    worn,
    weather,
    ratings,
    preference,
    firstDay,
    name,
    occasion,
  } = current
  const data = useMemo<Data>(
    () => ({
      items,
      plan,
      notes,
      saved: favoriteLooks,
      worn,
      weather,
      ratings,
      preference,
      firstDay,
      name,
      occasion,
    }),
    [items, plan, notes, favoriteLooks, worn, weather, ratings, preference, firstDay, name, occasion],
  )
  const sample = useMemo(() => !items.some(isPersonal), [items])
  const trips = Array.isArray(current.packing) ? current.packing.filter(validTrip) : []
  const [{ date, trip, follow }, focus] = useState<{ date: string; trip?: DateRange; follow?: boolean }>(
    () => {
      const active = trips.find(
        (t) =>
          t.sample === sample &&
          (initialDate ? includesDay(t, initialDate) : offset(t.start, t.count - 1) >= today),
      )
      const range = active && { start: active.start, count: active.count }
      if (initialDate) return { date: initialDate, trip: range }
      if (active) return { date: active.start < today ? today : active.start, trip: range }
      // Once today's outfit is worn, the open question is tomorrow.
      const dressed = data.worn?.some((entry) => entry.date === today)
      const date =
        Object.keys(data.plan)
          .sort()
          .find((d) => d >= today) ?? (dressed ? offset(today, 1) : today)
      return { date, follow: date === today }
    },
  )
  // Browsing Thursday's outfit shouldn't start a second suitcase on Thursday.
  // Keep the selected date independent from the trip's start and duration.
  function select(next: string) {
    const prior =
      trip && includesDay(trip, next)
        ? trip
        : trips.find((t) => t.sample === sample && includesDay(t, next))
    focus({ date: next, trip: prior && { start: prior.start, count: prior.count } })
  }
  function selectRange(range: DateRange) {
    focus({ date: includesDay(range, date) ? date : range.start, trip: range })
  }
  const [mode, show] = useState<'week' | 'saved'>()
  const draft = useRef<Draft>(undefined)
  const [moving, setMoving] = useState<string>()
  // Follow the user's clock only for an implicit default. Leave a date
  // chosen on purpose and any open week preview untouched at midnight.
  useEffect(() => {
    if (follow && !mode && date !== today) focus({ date: today, follow: true })
  }, [date, today, follow, mode])
  const range = trip ?? { start: date, count: 7 }
  const view = useMemo(() => previewWardrobe(data, [date]), [data, date])
  const replacing = !!view.replaceSamples.length
  const expected = tripWeather(current, date)
  const preview = useMemo(() => {
    const weather = expected ?? weatherFor(dateOf(date), view.data.weather)
    // Today's suggestion follows the occasion chosen on Today.
    const occasion = date === today ? view.data.occasion : defaultOccasion(date)
    return planWeek(view.data, [{ date, occasion, weather }])
  }, [view, date, today, expected])
  const day = preview.days[0]
  const kept = date < today ? view.data.plan[date] : undefined
  const keptPieces = kept ? partOf(data.items, kept) : []
  // What was planned for a past day stays as it was, even with pieces in the wash.
  const past = !!kept && keptPieces.length === kept.ids.length
  // There is nothing left to plan for a day that has passed without a plan.
  // The same goes for today once an outfit has been worn.
  const dressed = !!data.worn?.some((entry) => entry.date === today)
  const gone = (date < today || (date === today && dressed)) && !data.plan[date] && !sample
  const look = past ? kept : gone ? undefined : day?.look
  const lookPieces = past ? keptPieces : (day?.pieces ?? [])
  const short = shortPlanner(width, height)
  const sideways = short && width >= 460
  const compact = width < 880 || sideways
  const earlyAction = compact && height < 720
  const topPacking = !small || (sideways && width >= 530)
  const existing = !!view.data.plan[date]
  const laundry = existing
    ? data.items.filter(
        (p) => p.laundry && isPersonal(p) !== sample && data.plan[date].ids.includes(p.id),
      )
    : []
  const saved = daysFrom(range.start, range.count).some((d) =>
    data.plan[d]?.ids.some((id) => data.items.some((p) => p.id === id && isPersonal(p) !== sample)),
  )
  const addLook = look && !existing && (
    <Action
      label={replacing ? 'Replace sample' : 'Add to planner'}
      on={() => save({ additions: { [date]: look }, replaceSamples: view.replaceSamples })}
      style={{ height: 44, paddingHorizontal: sideways ? 9 : 13 }}
    />
  )
  // A plan for the week starts tomorrow when today is already settled.
  const settled = dressed && !data.plan[today] ? offset(today, 1) : today
  const editorStart = mode === 'week' && !trip && range.start < settled ? settled : range.start
  const words = width < 370 || width >= 380
  const removeLook = data.plan[date] && (
    <View style={[row, { gap: words ? 16 : 6 }]}>
      {existing &&
        (words ? (
          <Tap label="Move to another day" on={() => setMoving(date)} style={link}>
            <T f="s" size={14} color={accent}>
              Move
            </T>
          </Tap>
        ) : (
          <Round label="Move to another day" icon={CalendarSync} on={() => setMoving(date)} />
        ))}
      {words ? (
        <Tap label="Remove from planner" on={() => remove(date)} style={link}>
          <T f="s" size={14} color={muted}>
            Remove
          </T>
        </Tap>
      ) : (
        <Round label="Remove from planner" icon={CalendarMinus} on={() => remove(date)} />
      )}
    </View>
  )
  const packing = saved && (
    <Tap label="Packing list" on={() => show('saved')} style={link}>
      <Luggage size={17} color={accent} />
      <T f="s" size={14} color={accent}>
        Packing list
      </T>
    </Tap>
  )
  const ahead = (
    <ComingUp
      data={data}
      clear={clear}
      today={today}
      date={date}
      select={(next) => {
        select(next)
        // On a phone the chosen day opens above this list.
        if (compact) backToTop()
      }}
    />
  )
  const pickLabel = existing ? 'Pick another outfit' : 'Pick an outfit'
  // A note says what the day is for, so it comes first. Adding one can wait.
  const note = (
    <DayNote key={date} date={date} note={notes?.[date]} save={(text) => annotate(date, text)} />
  )
  return (
    <View style={{ gap: short ? 8 : small ? 16 : 24 }}>
      <View style={[spread, { gap: 8, flexWrap: width < 300 ? 'wrap' : 'nowrap' }]}>
        <T
          heading
          f="h"
          size={small ? (width < 365 ? 24 : 30) : width < 670 ? 35 : 43}
          style={{ flexShrink: 1 }}
        >
          Outfit planner
        </T>
        <View style={[row, { gap: 22 }]}>
          {topPacking && packing}
          <Action
            label="Plan week or trip"
            on={() => show('week')}
            icon={width < 410 ? undefined : Sparkles}
            style={{ height: small ? 43 : 48, paddingHorizontal: small ? 12 : 20 }}
          />
        </View>
      </View>
      <View
        style={{
          flexDirection: compact && !sideways ? 'column' : 'row',
          alignItems: compact ? 'stretch' : 'flex-start',
          gap: short ? 12 : small ? 14 : 32,
        }}
      >
        {compact ? (
          <View style={sideways && { flex: 1 }}>
            <WeekStrip data={data} date={date} select={select} />
          </View>
        ) : (
          <View style={{ width: '41%', gap: 22 }}>
            <View style={[panel, { padding: 24 }]}>
              <Calendar data={data} selected={date} on={select} />
            </View>
            {ahead}
          </View>
        )}
        <View style={{ flexGrow: 1, flexBasis: compact && !sideways ? 'auto' : 0, gap: short ? 8 : 14 }}>
          {(!short || look) && (
            <View style={[spread, { gap: 8 }]}>
              <View style={{ flexShrink: 1 }}>
                <T f="h" size={small || sideways ? 22 : 27} heading={2}>
                  {sideways && width < 560
                    ? shortDate(date)
                    : width < 370 || sideways || (earlyAction && width < 530 && addLook)
                      ? weekday(date) + ', ' + shortDate(date)
                      : longDate(date)}
                </T>
                {!replacing && earlyAction && preview.sample && addLook && (
                  <T f="s" color={accent} size={13}>
                    Sample look
                  </T>
                )}
              </View>
              {existing || replacing
                ? removeLook
                : earlyAction
                  ? addLook
                  : look && (
                      <T f="s" color={accent} size={13}>
                        {preview.sample ? 'Sample look' : 'Suggested'}
                      </T>
                    )}
            </View>
          )}
          {!!notes?.[date] && note}
          {replacing && (
            <View style={[row, { gap: 12, backgroundColor: lilac, padding: 12, borderRadius: 16 }]}>
              <View style={{ flex: 1, gap: 3 }}>
                <T f="s" size={14}>
                  Sample outfit planned
                </T>
                <T color={muted} size={14} lines={2}>
                  {data.plan[date].title}
                </T>
              </View>
              {addLook}
            </View>
          )}
          {gone ? (
            <PastDay key={'past' + date} data={data} date={date} view={viewLook} log={wear} />
          ) : look ? (
            <>
              {replacing && (
                <T f="s" size={14} color={accent}>
                  With your clothes
                </T>
              )}
              <Tap label={look.title} on={() => open(look, date)}>
                <Collage
                  items={lookPieces}
                  style={{
                    width: '100%',
                    aspectRatio: !small || sideways ? 1.92 : earlyAction ? 1.75 : 1.4,
                    borderRadius: 20,
                  }}
                />
              </Tap>
              <View style={[spread, { gap: 12 }]}>
                <View style={{ flex: 1, gap: 3 }}>
                  <T f="h" size={small ? 23 : 26} heading={3}>
                    {look.title}
                  </T>
                  <T color={muted} size={14}>
                    {look.occasion} · {countLabel(lookPieces.length, 'piece')}
                  </T>
                </View>
                {!earlyAction && !replacing && addLook}
                {!topPacking && existing && packing}
              </View>
              <T color={muted} style={{ lineHeight: 22 }}>
                {look.story}
              </T>
              {existing && date <= today && (
                <WearAction data={data} look={look} onWear={wear} day={date} />
              )}
            </>
          ) : (
            <PlannerPrompt
              data={data}
              existing={existing}
              hint={
                laundry.length
                  ? 'In laundry · ' + laundry.map((p) => p.name).join(', ')
                  : (day?.hint ?? preview.hint)
              }
              repair={laundry.length ? () => open(data.plan[date], date) : undefined}
              add={add ?? (() => generate(date))}
              basics={basics}
              wardrobe={wardrobe}
              remove={short && removeLook}
            />
          )}
          <View style={[spread, { gap: 6 }]}>
            {look && date >= today && (
              <Tap label={pickLabel} on={() => generate(date)} style={link}>
                <T f="s" size={14} color={accent}>
                  {pickLabel}
                </T>
                <ChevronRight size={16} color={accent} />
              </Tap>
            )}
            {!topPacking && !(look && existing) && packing}
          </View>
          {!notes?.[date] && note}
        </View>
      </View>
      {compact && ahead}
      {moving && data.plan[moving] && (
        <PlanOutfit
          data={data}
          look={data.plan[moving]}
          today={today}
          from={moving}
          close={() => setMoving(undefined)}
          save={(to) => {
            setMoving(undefined)
            select(to)
            move(moving, to)
          }}
        />
      )}
      {mode && (
        <WeekEditor
          draft={draft}
          data={data}
          start={editorStart}
          count={range.count}
          packing={trips}
          markClean={markClean}
          onRange={mode === 'week' ? (trip) => focus({ date: trip.start, trip }) : selectRange}
          onPacking={(next, range) => {
            selectRange(range)
            onPacking(next)
          }}
          savedOnly={mode === 'saved'}
          forecast={forecast}
          add={add}
          basics={basics}
          wardrobe={wardrobe}
          close={() => show(undefined)}
          save={(change) => {
            draft.current = undefined
            if (change.trip) selectRange(change.trip)
            show(undefined)
            save(change)
          }}
        />
      )}
    </View>
  )
}

type EditorProps = Pick<Props, 'data' | 'markClean' | 'add' | 'basics' | 'wardrobe' | 'forecast'> & {
  draft: React.RefObject<Draft | undefined>
  start: string
  count: number
  packing: Trip[]
  onRange: (range: DateRange) => void
  onPacking: (next: Data['packing'], range: Settings['range']) => void
  savedOnly: boolean
  close: () => void
  save: Props['save']
}

// A trip can be somewhere warmer, or too far ahead for a forecast. The person can
// then say what to expect on all its days.
type Destination = { city: string; days: Forecast; expected?: Weather }
const expectations: { name: string; temp: number; condition: Weather['condition'] }[] = [
  { name: 'Cold', temp: 0, condition: 'Cloudy' },
  { name: 'Cool', temp: 10, condition: 'Cloudy' },
  { name: 'Mild', temp: 18, condition: 'Partly cloudy' },
  { name: 'Warm', temp: 25, condition: 'Sunny' },
  { name: 'Hot', temp: 32, condition: 'Sunny' },
]
type Settings = {
  range: DateRange
  reuse: boolean
  destination?: Destination
  defaults?: Occasion
  byDate: Record<string, Occasion>
}
// One day's change only fits the wardrobe and settings it was made with.
type Adjusted = { data: Data; settings: Settings; plan: WeekPlan }
// Closing the sheet by accident should not undo the choices made in it.
type Draft = { start: string; count: number; settings: Settings; adjusted?: Adjusted }
type Page = 'week' | 'dates' | 'occasions' | 'weather' | 'look' | 'packing'

const tripLabel = ({ temp }: Weather) => {
  const known = expectations.find((e) => e.temp === temp)
  return (known ? known.name + ', ' : '') + temp + '°C'
}

// A saved trip opens with the weather and occasion it was planned with.
function startWith(data: Data, trips: Trip[], range: DateRange): Settings {
  const sample = !data.items.some(isPersonal)
  const trip = trips.find(
    (t) => t.start === range.start && t.count === range.count && t.sample === sample,
  )
  const kinds = daysFrom(range.start, range.count).flatMap((d) => data.plan[d]?.occasion ?? [])
  const same = trip && kinds.length > 1 && kinds.every((kind) => kind === kinds[0])
  const { expected } = trip ?? {}
  return {
    range,
    reuse: false,
    byDate: {},
    defaults: same ? kinds[0] : undefined,
    destination: expected && { city: tripLabel(expected), days: {}, expected },
  }
}

function WeekEditor({
  draft,
  data,
  markClean,
  packing,
  onRange,
  onPacking,
  start,
  count,
  savedOnly,
  add,
  basics,
  wardrobe,
  forecast,
  close,
  save,
}: EditorProps) {
  const { width } = useWindowDimensions()
  const small = width < 600
  const kept = draft.current
  const resumed = !savedOnly && kept?.start === start && kept.count === count ? kept : undefined
  const [settings, configure] = useState(
    () => resumed?.settings ?? startWith(data, packing, { start, count }),
  )
  const { range, reuse, destination, defaults, byDate } = settings
  const [page, show] = useState<Page>(savedOnly ? 'packing' : 'week')
  const [chosen, setChosen] = useState<string>()
  const [adjusted, adjust] = useState(resumed?.adjusted)
  useEffect(() => {
    if (!savedOnly) draft.current = { start, count, settings, adjusted }
  }, [draft, savedOnly, start, count, settings, adjusted])

  const view = useMemo(() => previewWardrobe(data, daysFrom(range.start, range.count)), [data, range])
  // One usual day stands in for a whole trip in another season.
  const base = useMemo(() => weatherFor(dateOf(range.start), data.weather), [range.start, data.weather])
  const usual = base !== data.weather
  const setting = usual ? `About ${base.temp}°C` : Math.round(base.temp) + '°C setting'
  const source = useMemo(
    () =>
      planWeek(
        view.data,
        daysFrom(range.start, range.count)
          .filter((date) => !savedOnly || view.data.plan[date])
          .map((date) => ({
            date,
            occasion: byDate[date] ?? defaults ?? defaultOccasion(date),
            weather: destination?.expected ?? destination?.days[date] ?? base,
          })),
        { reuse },
      ),
    [view, range, defaults, byDate, destination, reuse, savedOnly, base],
  )

  // An individual edit preserves the other six looks. A new range, wardrobe or
  // forecast requires a fresh plan, including any dates already on the calendar.
  const plan = adjusted?.data === data && adjusted.settings === settings ? adjusted.plan : source
  function update(changes: Partial<Settings>) {
    // Keep individual occasion choices across a trip or forecast change.
    const choices = { ...byDate }
    for (const d of plan.days) if (!d.existing) choices[d.date] = d.occasion
    configure({ ...settings, byDate: choices, ...changes })
    adjust(undefined)
  }
  const day = plan.days.find((d) => d.date === chosen)
  const toSave: Record<string, Look> = {}
  for (const d of plan.days) if (d.look && !d.existing) toSave[d.date] = d.look
  const n = Object.keys(toSave).length
  const replacing = view.replaceSamples.filter((date) => toSave[date])
  const distinct = distinctOutfits(Object.values(toSave))
  const existing = plan.days.filter((d) => d.existing).length
  const available = plan.days.filter((d) => d.look).length
  const highs = plan.days.filter((d) => destination?.days[d.date]).length
  const back = () => show(savedOnly ? 'packing' : 'week')
  const changeDay = (date: string, occasion?: Occasion) =>
    adjust({ data, settings, plan: refreshDay(view.data, plan, date, occasion) })
  const openDay = (date: string | undefined, target: 'look' | 'occasions') => {
    setChosen(date)
    show(target)
  }
  const dates = (
    <Tap
      label={rangeLabel(range.start, range.count) + ', change dates'}
      on={() => show('dates')}
      style={link}
    >
      <CalendarDays size={17} color={ink} />
      <T f="s" size={small ? 14 : 15}>
        {rangeLabel(range.start, range.count)}
      </T>
      <ChevronDown size={16} color={muted} />
    </Tap>
  )
  if (page === 'dates')
    return (
      <Dates
        data={data}
        start={range.start}
        count={range.count}
        close={back}
        apply={(start, count) => {
          if (start !== range.start || count !== range.count) {
            update({ range: { start, count } })
            if (savedOnly && daysFrom(start, count).some((d) => data.plan[d])) onRange({ start, count })
          }
          back()
        }}
      />
    )
  if (page === 'weather')
    return (
      <WeatherPicker
        data={data}
        range={range}
        current={destination}
        forecast={forecast}
        close={back}
        apply={(next) => {
          update({ destination: next })
          back()
        }}
      />
    )
  if (page === 'occasions')
    return (
      <Sheet title={chosen ? longDate(chosen) : 'Set all occasions'} close={back}>
        <SheetStep page={page} />
        {!chosen && <T color={muted}>This applies to open days. Existing plans stay in place.</T>}
        <Choice
          list={chosen ? occasions : ['Workdays & weekends', ...occasions]}
          value={day?.occasion ?? defaults ?? 'Workdays & weekends'}
          on={(occasion: Occasion | 'Workdays & weekends') => {
            if (chosen && occasion !== 'Workdays & weekends') {
              if (day?.occasion !== occasion) changeDay(chosen, occasion)
            } else {
              update({ defaults: occasion === 'Workdays & weekends' ? undefined : occasion, byDate: {} })
            }
            back()
          }}
        />
      </Sheet>
    )
  if (page === 'look' && day?.look)
    return (
      <Sheet title={longDate(day.date)} close={back}>
        <SheetStep page={page} />
        <Collage items={day.pieces} style={{ width: '100%', aspectRatio: 1.4, borderRadius: 18 }} />
        <View style={{ gap: 7 }}>
          <T size={24} f="h">
            {day.look.title}
          </T>
          <T color={muted} style={{ lineHeight: 22 }}>
            {day.look.story}
          </T>
          <T size={14} f="m">
            {day.pieces.map((p) => p.name).join(' · ')}
          </T>
        </View>
        {!!day.alternatives.length && (
          <Action
            label={'Refresh ' + longDate(day.date)}
            caption="Try another look"
            icon={RefreshCw}
            secondary
            on={() => changeDay(day.date)}
          />
        )}
        <Action label={'Back to outfits'} on={back} />
      </Sheet>
    )
  if (page === 'packing')
    return (
      <Sheet title="Packing list" width={630} close={savedOnly ? close : back}>
        <SheetStep page={page} />
        <Packing
          data={data}
          markClean={markClean}
          plan={plan}
          range={range}
          expected={destination?.expected}
          packing={packing}
          onPacking={onPacking}
          dates={savedOnly ? dates : undefined}
          done={savedOnly ? close : back}
        />
      </Sheet>
    )
  const columns = Math.min(range.count, width < 640 ? 2 : width < 890 ? 3 : 4)
  const missing = !available
  const horizontal = columns > 2 && width >= 735
  const packLight = n > 0 && range.count > 1 && (
    <Tap
      label="Pack light"
      selected={reuse}
      on={() => update({ reuse: !reuse })}
      style={[
        link,
        { borderRadius: 22, paddingHorizontal: small ? 11 : 15, backgroundColor: reuse ? ink : tile },
      ]}
    >
      {reuse ? <Check color={paper} size={17} /> : <Luggage color={ink} size={17} />}
      <T size={14} f="s" color={reuse ? paper : ink}>
        Pack light
      </T>
    </Tap>
  )
  const outlook = destination?.city ?? (forecast && !usual ? 'Use forecast' : setting)
  const weather = (
    <View style={[row, { gap: 6, flexShrink: 1 }]}>
      {forecast && !usual && !destination?.expected ? (
        <CloudSun color={accent} size={17} />
      ) : (
        <Sky weather={destination?.expected ?? base} size={19} />
      )}
      <T size={14} f="m" color={accent} lines={1} style={{ flexShrink: 1 }}>
        {outlook}
      </T>
      <ChevronDown size={15} color={accent} />
    </View>
  )
  return (
    <Sheet
      title={range.count === 7 ? 'Plan my week' : 'Plan ' + range.count + ' days'}
      close={close}
      width={columns === 1 ? 480 : columns === 2 ? 590 : 940}
    >
      <SheetStep page={page} restore />
      <View style={{ gap: 6 }}>
        <View style={horizontal ? [row, { gap: 28 }] : { gap: 3 }}>
          <View style={[spread, { gap: 6 }]}>
            {dates}
            {!horizontal && packLight}
          </View>
          {n > 0 && (
            <View style={[spread, { gap: 6 }, horizontal && { flex: 1 }]}>
              <Tap
                label={outlook + ', change weather'}
                on={() => show('weather')}
                style={{ minHeight: 40, justifyContent: 'center', flexShrink: 1 }}
              >
                {weather}
              </Tap>
              {range.count > 1 && (
                <Tap label="Set all occasions" on={() => openDay(undefined, 'occasions')} style={link}>
                  <T size={14} f="s" color={accent}>
                    Set all occasions
                  </T>
                  <ChevronDown size={15} color={accent} />
                </Tap>
              )}
            </View>
          )}
          {horizontal && packLight}
        </View>
        {destination && !destination.expected && (
          <T color={muted} size={13}>
            {highs ? 'Daytime highs from Open-Meteo.' : 'No forecast for these dates.'}
            {highs < plan.days.length
              ? usual
                ? ` Dates without a forecast use ${base.temp}°C, usual for the season.`
                : ' Dates without a forecast use your ' + setting + '.'
              : ''}
          </T>
        )}
        {!!destination?.expected && data.items.some((p) => p.stored) && (
          <T color={muted} size={13}>
            Clothes you’ve put away are left out. Take them out in Wardrobe.
          </T>
        )}
        {reuse && !!packLight && (
          <T color={muted} size={13}>
            Rewear versatile pieces to pack fewer items.
          </T>
        )}
      </View>
      {missing ? (
        <PlannerPrompt
          data={data}
          existing={!!existing}
          hint={plan.days.find((d) => d.existing)?.hint ?? plan.hint}
          add={add}
          basics={basics}
          wardrobe={wardrobe}
          close={() => {
            // Resume the chosen trip after the user picks missing basics.
            if (range.start !== start || range.count !== count) onRange(range)
            close()
          }}
        />
      ) : (
        <>
          {!!replacing.length && (
            <View style={{ backgroundColor: lilac, borderRadius: 14, gap: 5, padding: 12 }}>
              <T size={14} f="s">
                Replace {countLabel(replacing.length, 'sample outfit')}?
              </T>
              <T size={14} color={muted} style={{ lineHeight: 20 }}>
                {replacing.length === range.count
                  ? rangeLabel(range.start, range.count)
                  : replacing.map(shortDate).join(' · ')}{' '}
                · Your personal plans stay as they are.
              </T>
            </View>
          )}
          {plan.hint && (
            <T size={14} color={muted}>
              {plan.hint}
            </T>
          )}
          <View style={{ gap: 14 }}>
            {Array.from({ length: Math.ceil(plan.days.length / columns) }, (_, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: small ? 10 : 16 }}>
                {Array.from({ length: columns }, (_, j) => {
                  const index = i * columns + j
                  const day = plan.days[index]
                  return day ? (
                    <DayCard
                      key={day.date}
                      day={day}
                      tint={index}
                      preview={() => openDay(day.date, 'look')}
                      change={() => openDay(day.date, 'occasions')}
                      refresh={() => changeDay(day.date)}
                      high={destination?.days[day.date]}
                      note={data.notes?.[day.date]}
                    />
                  ) : (
                    <View key={index} style={{ flex: 1 }} />
                  )
                })}
              </View>
            ))}
          </View>
          <SheetFooter>
            <View style={{ gap: 9 }}>
              <T size={13} color={muted} style={{ textAlign: 'center' }}>
                {plan.sample ? 'Sample wardrobe · ' : ''}
                {distinct < n
                  ? countLabel(distinct, 'look') + ' for ' + countLabel(n, 'day')
                  : countLabel(plan.packed.length, 'piece') +
                    (existing ? '' : ' for ' + countLabel(available, 'day'))}
                {existing ? ' · ' + existing + ' already planned' : ''}
              </T>
              <View style={[row, { gap: 10 }]}>
                {!!plan.packed.length && (
                  <Action
                    label="Packing list"
                    icon={small ? undefined : Luggage}
                    on={() => show('packing')}
                    secondary
                    style={{ flex: 1, paddingHorizontal: 6 }}
                  />
                )}
                <Action
                  label={
                    replacing.length
                      ? n === replacing.length
                        ? n === 1
                          ? 'Replace sample'
                          : 'Replace samples'
                        : 'Update ' + countLabel(n, 'day')
                      : n
                        ? 'Save ' + countLabel(n, 'day')
                        : 'Done'
                  }
                  on={
                    n
                      ? () =>
                          save({
                            additions: toSave,
                            replaceSamples: replacing,
                            trip: { ...range, sample: plan.sample, expected: destination?.expected },
                          })
                      : close
                  }
                  style={{ flex: 1.1, paddingHorizontal: 6 }}
                />
              </View>
            </View>
          </SheetFooter>
        </>
      )}
    </Sheet>
  )
}

function DayCard({
  day,
  tint,
  preview,
  change,
  refresh,
  high,
  note,
}: {
  day: WeekDay
  tint: number
  preview: () => void
  change: () => void
  refresh: () => void
  high?: Weather
  note?: string
}) {
  const { date, look, existing } = day
  return (
    <View style={{ flex: 1, gap: 5 }}>
      <View style={[spread, { gap: 3, minHeight: 21 }]}>
        <T size={14} f="s" lines={1} style={{ flexShrink: 1 }}>
          {weekday(date)} {dateOf(date).getDate()}
        </T>
        {high && (
          <View style={[row, { gap: 3 }]}>
            <Sky weather={high} size={16} />
            <T f="m" size={13}>
              {Math.round(high.temp)}°C
            </T>
          </View>
        )}
      </View>
      {look ? (
        <Tap label={'Preview ' + longDate(date)} on={preview}>
          <Collage
            items={day.pieces}
            tint={tint}
            style={{ width: '100%', aspectRatio: 1.55, borderRadius: 14 }}
          />
        </Tap>
      ) : (
        <View style={[center, { flexGrow: 1, padding: 10, borderRadius: 14, backgroundColor: tile }]}>
          <T size={13} color={muted} style={{ textAlign: 'center' }}>
            {day.hint}
          </T>
        </View>
      )}
      {existing ? (
        <View style={link}>
          <LockKeyhole size={14} color={muted} />
          <T size={13} color={muted} f="m" lines={1}>
            Planned
          </T>
        </View>
      ) : (
        <View style={[spread, { gap: 2 }]}>
          <Tap
            label={day.occasion + ', change occasion for ' + longDate(date)}
            on={change}
            style={[link, { flexShrink: 1, gap: 3 }]}
          >
            <T size={14} f="m" lines={1} style={{ flexShrink: 1 }}>
              {day.occasion}
            </T>
            <ChevronDown size={14} color={muted} />
          </Tap>
          <Round
            label={
              day.alternatives.length
                ? 'Refresh ' + longDate(date)
                : 'No other look for ' + longDate(date)
            }
            disabled={!day.alternatives.length}
            icon={RefreshCw}
            size={34}
            glyph={15}
            on={refresh}
          />
        </View>
      )}
      {!!note && (
        <T size={13} color={accent} f="m" lines={2} style={{ lineHeight: 18 }}>
          {note}
        </T>
      )}
    </View>
  )
}

function Dates({
  data,
  start,
  count,
  close,
  apply,
}: Pick<EditorProps, 'data' | 'start' | 'count' | 'close'> & {
  apply: (start: string, count: number) => void
}) {
  const [date, select] = useState(start)
  const [length, setLength] = useState(count)
  const days = useRef<ScrollView>(null)
  const [month, browse] = useState(start.slice(0, 7))
  const { width, height } = useWindowDimensions()
  const safe = useSafeAreaInsets()
  const sideways = height < 540 && width >= 460
  const split = sideways && width < 530
  const mobile = width < 600
  // Budget for the sheet heading and padding, plus the fixed duration and
  // apply controls in portrait. On very short phones, open the full month
  // through the week strip instead of shrinking the dates into tiny buttons.
  const space =
    Math.floor(height * 0.91) - (sideways ? (mobile ? 116 : 102) : 252 + (mobile ? safe.bottom : 0))
  // On a short phone, one row of days that scrolls leaves the month its space.
  const oneRow = !sideways && space < 245 + 47
  const room = sideways || oneRow ? space : space - 47
  const strip = split || room < (sideways ? 214 : 245)
  const hidden = !strip && month !== date.slice(0, 7)
  const calendar = strip ? (
    <WeekStrip data={data} date={date} duration={length} select={select} />
  ) : (
    <Calendar
      data={data}
      selected={date}
      duration={length}
      on={select}
      onMonthChange={browse}
      maxHeight={room}
    />
  )
  const dayCount = (n: number) => (
    <Tap
      key={n}
      label={countLabel(n, 'day')}
      selected={n === length}
      on={() => setLength(n)}
      style={[
        center,
        {
          ...(oneRow ? { width: 42 } : { flex: 1 }),
          height: split ? 40 : 42,
          borderRadius: 12,
          backgroundColor: n === length ? ink : tile,
        },
      ]}
    >
      <T f="s" color={n === length ? paper : ink}>
        {n}
      </T>
    </Tap>
  )
  const controls = (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 8 }}>
        <View accessibilityLiveRegion="polite" style={[spread, { flexWrap: 'wrap', gap: 4 }]}>
          <T f="s">{split ? 'Days' : 'Number of days'}</T>
          <T color={muted} size={14}>
            {rangeLabel(date, length)}
          </T>
        </View>
        {oneRow ? (
          <ScrollView
            ref={days}
            horizontal
            showsHorizontalScrollIndicator={false}
            onLayout={() => days.current?.scrollTo({ x: (count - 4) * 47, animated: false })}
            contentContainerStyle={{ gap: 5 }}
          >
            {Array.from({ length: longestTrip }, (_, i) => dayCount(i + 1))}
          </ScrollView>
        ) : (
          <View style={{ gap: 5 }}>
            {(split
              ? [
                  [1, 2, 3, 4, 5],
                  [6, 7, 8, 9, 10],
                  [11, 12, 13, 14],
                ]
              : [
                  [1, 2, 3, 4, 5, 6, 7],
                  [8, 9, 10, 11, 12, 13, 14],
                ]
            ).map((choices) => (
              <View key={choices[0]} style={[row, { gap: 5 }]}>
                {choices.map(dayCount)}
              </View>
            ))}
          </View>
        )}
      </View>
      <Action
        label={hidden ? 'Choose a start date' : 'Apply dates'}
        disabled={hidden}
        on={() => apply(date, length)}
        style={{ height: 46 }}
      />
    </View>
  )
  return (
    <Sheet title="Choose a start date" close={close} width={sideways ? 700 : 478}>
      {sideways ? (
        <View style={[row, { gap: split ? 12 : 22 }]}>
          <View style={{ flex: 1.1 }}>{calendar}</View>
          <View style={{ flex: 1 }}>{controls}</View>
        </View>
      ) : (
        <>
          {calendar}
          <SheetFooter>{controls}</SheetFooter>
        </>
      )}
    </Sheet>
  )
}

function WeatherPicker({
  data,
  range,
  forecast,
  current,
  close,
  apply,
}: {
  data: Data
  range: { start: string; count: number }
  forecast?: Props['forecast']
  current?: Destination
  close: () => void
  apply: (next?: Destination) => void
}) {
  const [city, setCity] = useState(
    () => (current?.expected ? undefined : current?.city) ?? data.weather.city ?? nearbyCity(),
  )
  const [loading, busy] = useState(false)
  const [error, warn] = useState('')
  const request = React.useRef(0)
  async function load() {
    if (!forecast) return
    const id = ++request.current
    busy(true)
    warn('')
    try {
      const days = await forecast(city.trim())
      if (id !== request.current) return
      const first = daysFrom(range.start, range.count).find((date) => days[date])
      if (!first) warn('No forecast for these dates yet. Pick what to expect below.')
      else apply({ city: days[first].city || city.trim(), days })
    } catch {
      if (id === request.current) warn('Couldn’t load the forecast. Check the city or try again later.')
    } finally {
      if (id === request.current) busy(false)
    }
  }
  function cancel() {
    request.current++
    busy(false)
    warn('')
  }
  return (
    <Sheet
      title={range.count > 7 ? 'Weather for your trip' : 'Weather for your week'}
      close={() => {
        cancel()
        close()
      }}
    >
      <T color={muted} style={{ lineHeight: 22 }}>
        {forecast
          ? 'Use daytime highs from Open-Meteo for the next 14 days. Your usual weather setting stays the same.'
          : 'Going somewhere warmer or colder? Pick what to expect. Your usual weather setting stays the same.'}
      </T>
      {!!forecast && (
        <>
          <Field
            label="City"
            text="e.g. Lisbon"
            value={city}
            on={(name) => {
              cancel()
              setCity(name)
            }}
          />
          {!!error && <T color="#963d4b">{error}</T>}
          <Action
            label={loading ? 'Checking forecast…' : 'Use forecast'}
            icon={CloudSun}
            disabled={loading || !city.trim()}
            on={load}
          />
          <T f="s" size={14}>
            Or pick what to expect
          </T>
        </>
      )}
      <View style={[row, { gap: 6, flexWrap: 'wrap' }]}>
        {expectations.map(({ name, temp, condition }) => {
          const chosen = current?.expected?.temp === temp
          return (
            <Tap
              key={name}
              label={`${name}, about ${temp}°C`}
              selected={chosen}
              on={() => {
                cancel()
                const expected = { temp, condition }
                apply({ city: `${name}, ${temp}°C`, days: {}, expected })
              }}
              style={{
                alignItems: 'center',
                gap: 3,
                paddingVertical: 9,
                flexGrow: 1,
                flexBasis: 50,
                borderWidth: 1,
                borderRadius: 12,
                borderColor: chosen ? accent : line,
                backgroundColor: chosen ? lilac : paper,
              }}
              hover={{ backgroundColor: lilac }}
            >
              <Sky weather={{ temp, condition }} size={25} />
              <T f="s" size={14} color={chosen ? accent : ink}>
                {name}
              </T>
              <T size={13} color={muted}>
                {temp}°C
              </T>
            </Tap>
          )
        })}
      </View>
      {!!current && (
        <Action
          label="Use my weather setting"
          secondary
          on={() => {
            cancel()
            apply()
          }}
        />
      )}
    </Sheet>
  )
}

function Packing({
  data,
  expected,
  markClean,
  plan,
  range,
  packing,
  onPacking,
  dates,
  done,
}: Pick<EditorProps, 'packing' | 'onPacking' | 'data' | 'markClean'> & {
  plan: WeekPlan
  range: Settings['range']
  expected?: Weather
  dates?: React.ReactNode
  done: () => void
}) {
  const [reset, remember] = useState<{ plan: WeekPlan; checked: string[]; extras: Trip['extras'] }>()
  const undo = reset?.plan === plan ? reset : undefined
  const [sent, tell] = useState('')
  // An outfit in the wash still belongs to the trip. Keep clean garments
  // visible and checked and offer a direct way to mark each washed item ready.
  const available = new Map(
    data.items.filter((p) => isPersonal(p) !== plan.sample).map((p) => [p.id, p]),
  )
  const days = plan.days.flatMap((d) => {
    const look = d.look ?? (d.existing ? data.plan[d.date] : undefined)
    if (!look?.ids.length || look.ids.some((id) => !available.has(id))) return []
    return [{ date: d.date, existing: d.existing, look }]
  })
  const skipped = plan.days.filter((d) => !days.some((row) => row.date === d.date))
  const ids = [...new Set(days.flatMap((d) => d.look.ids))]
  const contents = ids.map((id) => available.get(id)!)
  const dirty = contents.filter((p) => p.laundry)
  const styles = distinctOutfits(days.map((d) => d.look))
  const summary =
    styles < days.length
      ? countLabel(styles, 'look') + ' for ' + countLabel(days.length, 'day')
      : countLabel(days.length, 'outfit')
  // Beyond a week, a weekday alone could be either of two days.
  const dayName = (date: string) =>
    weekday(date) + (range.count > 7 ? '\u00a0' + dateOf(date).getDate() : '')
  const matches = (t: Trip) =>
    t.sample === plan.sample && t.start === range.start && t.count === range.count
  const prior = packing.find(matches)
  const checked = prior?.checked.filter((id) => contents.some((p) => p.id === id && !p.laundry)) ?? []
  const extras = prior?.extras ?? []
  const total = contents.length + extras.length
  const packed = checked.length + extras.filter((e) => e.packed).length
  function check(next: string[], things = extras) {
    const remaining = packing.filter((t) => !matches(t))
    if (next.length || things.length || days.some((d) => d.existing)) {
      const looks: Trip['days'] = {}
      for (const d of days) looks[d.date] = d.look.ids
      remaining.unshift({
        ...range,
        sample: plan.sample,
        days: looks,
        checked: next,
        ...(things.length && { extras: things }),
        ...(expected && { expected }),
      })
    }
    remember(undefined)
    onPacking(remaining.length ? remaining : undefined, range)
  }
  async function share() {
    const clothes = contents.map((p) => ({
      name: p.name + (p.laundry ? ' (in the laundry)' : ''),
      packed: checked.includes(p.id),
    }))
    const result = await shareText(packingText(rangeLabel(range.start, range.count), clothes, extras))
    tell(result === 'copied' ? 'List copied' : result === 'failed' ? 'Couldn’t share. Try again.' : '')
  }
  return (
    <>
      <View style={{ gap: 10 }}>
        <View style={[spread, { gap: 6 }]}>
          {dates ?? <T f="s">{summary}</T>}
          {!!contents.length && (
            <View accessibilityLiveRegion="polite">
              <T size={14} f="s" color={accent}>
                {packed} of {total} packed
              </T>
            </View>
          )}
        </View>
        {!!contents.length && (
          <View style={{ height: 6, backgroundColor: lilac, borderRadius: 6 }}>
            <View
              style={{
                height: 6,
                backgroundColor: accent,
                borderRadius: 6,
                width: `${(packed / total) * 100}%`,
              }}
            />
          </View>
        )}
        {!!days.length && (
          <T size={14} color={muted}>
            {plan.sample ? 'Sample wardrobe · ' : ''}
            {days.length === 1 || offset(days[0].date, days.length - 1) === days[days.length - 1].date
              ? dates
                ? summary
                : rangeLabel(days[0].date, days.length)
              : days.map((d) => shortDate(d.date)).join(' · ')}
          </T>
        )}
        {!!dirty.length && (
          <View style={{ backgroundColor: lilac, padding: 12, borderRadius: 14, gap: 6 }}>
            <T size={14} f="s">
              {countLabel(dirty.length, 'item')} in the laundry
            </T>
            <T size={14} color={muted}>
              Mark washed items clean before packing them.
            </T>
          </View>
        )}
        {!plan.days.length && (
          <T color={muted}>No outfits planned for these dates. Choose a different range.</T>
        )}
        {days.some((d) => !d.existing) && (
          <T color={muted} size={14}>
            Save your outfits to reopen this list from the planner.
          </T>
        )}
        {days.length
          ? skipped.map((day) => (
              <T key={day.date} size={14} color={muted}>
                {shortDate(day.date)} · {day.hint}
              </T>
            ))
          : [...new Set(skipped.map((day) => day.hint))].map((hint) => (
              <T key={hint} color={muted}>
                {hint}
              </T>
            ))}
      </View>
      {categories.map((category) => {
        const items = contents.filter((p) => p.category === category)
        if (!items.length) return null
        return (
          <View key={category} style={{ gap: 4 }}>
            <T f="s" size={16}>
              {category}
            </T>
            {items.map((item) => {
              const selected = checked.includes(item.id)
              const worn = days.filter((d) => d.look?.ids.includes(item.id))
              return (
                <Tap
                  key={item.id}
                  label={(item.laundry ? 'Mark clean ' : selected ? 'Unpack ' : 'Pack ') + item.name}
                  selected={selected}
                  on={() =>
                    item.laundry
                      ? markClean(item.id)
                      : check(selected ? checked.filter((id) => id !== item.id) : [...checked, item.id])
                  }
                  style={[row, { gap: 12, paddingVertical: 5, borderRadius: 12 }]}
                  hover={{ backgroundColor: tile }}
                >
                  <View
                    style={{
                      width: 56,
                      height: 54,
                      borderRadius: 12,
                      padding: 5,
                      backgroundColor: tile,
                    }}
                  >
                    <Photo item={item} />
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <T f="m" color={selected ? muted : ink}>
                      {item.name}
                    </T>
                    <T size={13} color={muted}>
                      {worn.map((d) => dayName(d.date)).join(' · ')}
                    </T>
                  </View>
                  {item.laundry ? (
                    <View style={[row, { gap: 5 }]}>
                      <WashingMachine size={16} color={accent} />
                      <T f="s" size={14} color={accent}>
                        Mark clean
                      </T>
                    </View>
                  ) : (
                    <View
                      style={[
                        center,
                        {
                          height: 25,
                          width: 25,
                          borderRadius: 9,
                          borderWidth: 1,
                          borderColor: selected ? accent : '#c7c1ce',
                          backgroundColor: selected ? accent : paper,
                        },
                      ]}
                    >
                      {selected && <Check size={17} color={paper} />}
                    </View>
                  )}
                </Tap>
              )
            })}
          </View>
        )
      })}
      {!!contents.length && (
        <>
          <PackingExtras
            extras={extras}
            pieces={contents}
            weather={plan.days.map((d) => d.weather)}
            change={(next) => {
              tell('')
              check(checked, next)
            }}
          />
          <View style={[row, { gap: 12, flexWrap: 'wrap' }]}>
            <Tap label="Share list" on={share} style={[link, { minHeight: 44 }]}>
              <Share2 size={16} color={accent} />
              <T size={14} f="s" color={accent}>
                Share list
              </T>
            </Tap>
            <View accessibilityLiveRegion="polite">
              {!!sent && (
                <T size={14} color={muted}>
                  {sent}
                </T>
              )}
            </View>
          </View>
        </>
      )}
      <SheetFooter>
        <View style={[row, { gap: 10 }]}>
          {!!contents.length && (
            <Tap
              label={undo ? 'Undo packing reset' : 'Reset packing list'}
              disabled={!undo && !packed}
              on={() => {
                if (undo) check(undo.checked, undo.extras)
                else {
                  check(
                    [],
                    extras.map((e) => ({ ...e, packed: false })),
                  )
                  remember({ plan, checked, extras })
                }
              }}
              style={[link, center, { flex: 1, height: 50 }]}
            >
              {undo ? <Undo2 size={16} color={accent} /> : <RotateCcw size={16} color={muted} />}
              <View accessibilityLiveRegion="polite">
                <T size={14} f="s" color={undo ? accent : muted}>
                  {undo ? 'Cleared · Undo' : 'Reset'}
                </T>
              </View>
            </Tap>
          )}
          <Action
            label={dates ? 'Done' : 'Back to outfits'}
            on={done}
            style={{ flex: 1.15, paddingHorizontal: 6 }}
          />
        </View>
      </SheetFooter>
    </>
  )
}
