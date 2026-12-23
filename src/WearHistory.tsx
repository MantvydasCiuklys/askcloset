import React, { useMemo, useState } from 'react'
import { View, useWindowDimensions } from 'react-native'
import {
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  History,
  Shirt,
  Trash2,
} from 'lucide-react-native'
import {
  compactWears,
  wearKey,
  wearStats,
  wearOf,
  wornLook,
  wasWorn,
  wearStatus,
  wearDate,
  costPerWear,
  firstWear,
} from './wear'
import { coversResting, isResting, restingDays } from './wardrobeFilters'
import { localDate, partOf, isPersonal, type Data, type Look, type Piece, type Wear } from './stylist'
import { Calendar } from './Calendar'
import { euro } from './journal'
import { dayLabel, offset } from './planDates'
import { Collage } from './Outfit'
import {
  T,
  Tap,
  Action,
  Round,
  Photo,
  Sheet,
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

export function WearAction({
  data,
  look,
  onWear,
  wash,
  day,
  narrow,
}: {
  data: Data
  look: Look
  onWear: (look: Look, day?: string) => void
  wash?: (look: Look) => void
  // A planned day that has passed. Its clothes may be in the wash by now.
  day?: string
  // In a column beside the pieces, where the full words would wrap.
  narrow?: boolean
}) {
  const { width } = useWindowDimensions()
  const [choosing, choose] = useState(false)
  const [note, setNote] = useState('')
  const today = localDate()
  const past = !!day && day < today
  const items = partOf(data.items, look)
  if (
    !items.length ||
    items.length !== look.ids.length ||
    items.some((p) => !isPersonal(p) || (!past && p.laundry))
  )
    return null
  const logged = wasWorn(data, wearOf(look, past ? day : today))
  const when = past ? 'on ' + dayLabel(day) : 'today'
  const button = (
    <Action
      label={logged ? `Worn ${when}, remove from wear history` : 'I wore this ' + when}
      caption={logged ? 'Worn ' + when : narrow && !past ? 'Wore it today' : undefined}
      secondary
      icon={logged ? Check : Shirt}
      on={() => onWear(look, past ? day : undefined)}
      style={{
        paddingHorizontal: 9,
        ...((!day || (logged && wash)) && { flex: 1 }),
        ...(logged && { borderColor: lilac, backgroundColor: lilac }),
      }}
    />
  )
  const laundry = logged && wash && items.some((p) => !p.laundry) && (
    <Tap
      label="Laundry"
      hint="Choose which of these pieces need a wash"
      on={() => wash(look)}
      style={[center, { minHeight: 48, paddingHorizontal: 10 }]}
    >
      <T f="s" size={14} color={accent}>
        Laundry
      </T>
    </Tap>
  )
  if (day)
    return laundry ? (
      <View style={[row, { gap: 6 }]}>
        {button}
        {laundry}
      </View>
    ) : (
      button
    )
  return (
    <>
      <View style={[row, { gap: 6 }]}>
        {button}
        {laundry}
        {!(laundry && width < 360) && (
          <Tap
            label="Another day"
            hint="Log this outfit for a day that has passed"
            on={() => choose(true)}
            style={[center, { minHeight: 48, paddingHorizontal: 10 }]}
          >
            <T f="s" size={14} color={accent}>
              Another day
            </T>
          </Tap>
        )}
      </View>
      {choosing && (
        <Sheet title="When did you wear it?" close={() => choose(false)}>
          <Calendar
            data={{ plan: {} }}
            selected={today}
            latest={today}
            on={(date) => {
              if (!wasWorn(data, wearOf(look, date))) onWear(look, date)
              else setNote('Already logged for ' + dayLabel(date) + '.')
            }}
          />
          {!!note && (
            <View accessibilityLiveRegion="polite">
              <T size={14} color={muted}>
                {note}
              </T>
            </View>
          )}
        </Sheet>
      )}
    </>
  )
}

const daysLabel = (days: number) => days + (days === 1 ? ' day' : ' days')

function costs(data: Data, p: Piece, days: number) {
  const per = costPerWear(data, p.id, days)
  return daysLabel(days) + (per !== undefined ? ' · ' + euro(per) + ' per wear' : '')
}

export function WearSummary({ data, item, open }: { data: Data; item: Piece; open: () => void }) {
  const stats = useMemo(() => wearStats(data.worn).get(item.id), [data.worn, item.id])
  if (!stats) return null
  const last = wearDate(stats.latest, localDate())
  const when = last.relative?.toLowerCase() ?? last.calendar
  const summary = 'Worn ' + costs(data, item, stats.days)
  return (
    <Tap
      label={'View wear history for ' + item.name}
      hint={summary + '. Last worn ' + when}
      on={open}
      style={[row, { gap: 10, minHeight: 52 }]}
    >
      <History size={19} color={accent} />
      <View style={{ flex: 1, gap: 4 }}>
        <T f="s" size={15}>
          {summary}
        </T>
        <T color={muted} size={14}>
          Last worn {when}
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
  basics: () => void
  day: (date: string) => void
  rest: () => void
  select: (item: Piece) => void
  remove: (item: Wear) => void
  filter?: string
  clear: () => void
}

function MostWorn({
  data,
  select,
  favorites,
  inline,
}: Pick<Props, 'data' | 'select'> & {
  favorites: { item: Piece; days: number }[]
  inline: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const open = !inline || expanded
  return (
    <View
      style={{
        backgroundColor: tile,
        borderRadius: 18,
        paddingHorizontal: 15,
        paddingVertical: inline ? 5 : 16,
        gap: 6,
      }}
    >
      {inline ? (
        <Tap
          label={open ? 'Hide most worn' : 'Show most worn'}
          selected={open}
          on={() => setExpanded(!open)}
          style={[spread, { gap: 10, minHeight: 46 }]}
        >
          <T f="s" size={16} style={{ flexShrink: 1 }}>
            Most worn
          </T>
          <View style={[row, { gap: 8 }]}>
            {!open &&
              favorites.map(({ item }) => (
                <View key={item.id} style={{ width: 30, height: 33 }}>
                  <Photo item={item} />
                </View>
              ))}
            {open ? <ChevronUp size={17} color={muted} /> : <ChevronDown size={17} color={muted} />}
          </View>
        </Tap>
      ) : (
        <T f="s" size={17} heading={3}>
          Most worn
        </T>
      )}
      {open &&
        favorites.map(({ item, days }) => (
          <Tap
            key={item.id}
            label={'View ' + item.name}
            hint={costs(data, item, days)}
            on={() => select(item)}
            style={[row, { gap: 12, paddingVertical: 8 }]}
          >
            <View style={{ width: 46, height: 50 }}>
              <Photo item={item} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <T f="s" size={15} lines={2}>
                {item.name}
              </T>
              <T color={muted} size={14} style={{ lineHeight: 20 }}>
                {costs(data, item, days)}
              </T>
            </View>
            <ChevronRight size={16} color={muted} />
          </Tap>
        ))}
    </View>
  )
}

function WornPieces({
  entry,
  items,
  select,
  close,
}: Pick<Props, 'select'> & {
  entry: Wear
  items: Piece[]
  close: () => void
}) {
  const { calendar } = wearDate(entry.date, localDate())
  const dirty = items.some((p) => p.laundry)
  return (
    <Sheet title="Pieces worn" close={close}>
      <T f="s" color={accent}>
        {calendar + ' · ' + entry.occasion}
      </T>
      <T color={muted} style={{ lineHeight: 22 }}>
        {dirty
          ? 'Some pieces are in the laundry. Open a piece to mark it clean.'
          : 'This entry is part of an outfit. Open a piece to style it again.'}
      </T>
      {items.map((item) => (
        <Tap
          key={item.id}
          label={'View ' + item.name}
          on={() => {
            close()
            select(item)
          }}
          style={[row, { gap: 12 }]}
        >
          <View style={{ width: 54, height: 58, backgroundColor: tile, borderRadius: 12, padding: 5 }}>
            <Photo item={item} />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <T f="s" size={15}>
              {item.name}
            </T>
            <T size={14} color={item.laundry ? accent : muted}>
              {item.laundry ? 'In laundry' : item.category}
            </T>
          </View>
          <ChevronRight size={17} color={muted} />
        </Tap>
      ))}
    </Sheet>
  )
}

export function WearHistory({
  data,
  view,
  today,
  basics,
  day,
  rest,
  select,
  remove,
  filter,
  clear,
}: Props) {
  const { width: w } = useWindowDimensions()
  const [limit, more] = useState(12)
  const [detail, show] = useState<string>()
  const [picking, pickDay] = useState(false)
  const compact = w < 620
  const inline = w < 930
  const now = localDate()
  const byId = useMemo(() => new Map(data.items.map((p) => [p.id, p])), [data.items])
  const focus = filter ? byId.get(filter) : undefined
  // Older wardrobes may already contain duplicate records or missing items.
  // Project them without writing to storage just because this screen opened.
  const history = useMemo(
    () => compactWears(data.worn, (id) => byId.has(id)).sort((a, b) => b.date.localeCompare(a.date)),
    [data.worn, byId],
  )
  const entries = useMemo(
    () => (focus ? history.filter((entry) => entry.ids.includes(focus.id)) : history),
    [history, focus],
  )
  const stats = useMemo(() => wearStats(history), [history])
  const favorites = useMemo(
    () =>
      Array.from(stats)
        .flatMap(([id, stat]) => {
          const item = byId.get(id)
          return item && isPersonal(item) && stat.days > 1 ? [{ item, days: stat.days }] : []
        })
        .sort((a, b) => b.days - a.days)
        .slice(0, 3),
    [stats, byId],
  )
  const resting = useMemo(() => {
    const wears = wearStats(data.worn, now)
    if (!coversResting(wears, firstWear(data.worn), now)) return []
    return data.items.filter((item) => isPersonal(item) && isResting(item, wears))
  }, [data.items, data.worn, now])
  const month = useMemo(() => {
    const own = data.items.filter(isPersonal)
    const recent = history.filter(({ date }) => date <= now && date.slice(0, 7) === now.slice(0, 7))
    const ids = new Set(recent.flatMap((entry) => entry.ids))
    const used = own.filter((p) => ids.has(p.id)).length
    // With a handful of pieces the share says little yet.
    if (!used || own.length < 5) return ''
    return used === own.length
      ? 'This month you’ve worn everything you own.'
      : `This month you’ve worn ${used} of your ${own.length} pieces.`
  }, [data.items, history, now])
  const worn = detail && entries.find((entry) => wearKey(entry) === detail)
  const pieces = (entry: Wear) => entry.ids.flatMap((id) => byId.get(id) ?? [])
  function renderRow(entry: Wear, i: number) {
    const items = pieces(entry)
    const key = wearKey(entry)
    const status = wearStatus(items)
    const look = wornLook(data, entry)
    const title = items.length === 1 ? items[0].name : look.title
    const { relative, calendar } = wearDate(entry.date, now)
    const date = relative ?? calendar
    const weekday = new Date(entry.date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' })
    const names = items.map((p) => p.name).join(' · ')
    const detail = status === 'partial' ? ' · Partial look' : status === 'laundry' ? ' · In laundry' : ''
    const subtitle = entry.occasion + detail
    const description = ', ' + subtitle + (items.length > 1 ? ', ' + names : '')
    return (
      <View
        key={key}
        style={[row, { gap: 5, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: line }]}
      >
        <Tap
          label={'View ' + title + ' worn ' + date + description}
          hint={status === 'ready' ? 'Open outfit' : 'View pieces worn'}
          style={[row, { flex: 1, gap: compact ? 12 : 20 }]}
          on={() => (status === 'ready' ? view(look) : show(key))}
        >
          <Collage
            items={items}
            portrait={compact}
            tint={i}
            style={{
              width: compact ? (w < 360 ? 72 : 88) : 138,
              height: compact ? (w < 360 ? 80 : 94) : 100,
              borderRadius: 14,
            }}
          />
          <View style={{ flex: 1, gap: 4 }}>
            <T f="m" size={13} color={status === 'ready' ? muted : accent}>
              <T f="s" size={13} color={accent}>
                {relative ?? weekday + ', ' + calendar}
              </T>
              {' · ' + subtitle}
            </T>
            <T f="s" size={compact ? 16 : 19} color={ink} lines={2}>
              {title}
            </T>
            {/* The picture shows the rest on a phone, where names would double the row. */}
            {items.length > 1 && !compact && (
              <T size={14} color={muted} lines={2} style={{ lineHeight: 19 }}>
                {names}
              </T>
            )}
          </View>
          {!compact && <ChevronRight size={18} color={muted} />}
        </Tap>
        <Round
          icon={Trash2}
          label={'Remove wear from ' + date + ' for ' + title + description}
          plain
          glyph={17}
          size={44}
          on={() => remove(entry)}
        />
      </View>
    )
  }

  const own = data.items.some(isPersonal)
  const logDay = !focus && own && (
    <Action
      label="Log a day"
      icon={CalendarPlus}
      secondary
      on={() => pickDay(true)}
      style={{ height: 44, paddingHorizontal: 13 }}
    />
  )
  // The planner shows what was worn that day, or lets it be logged.
  const dayPicker = picking && (
    <Sheet title="Which day?" close={() => pickDay(false)}>
      <Calendar
        data={{ plan: {}, worn: data.worn }}
        selected={offset(now, -1)}
        latest={offset(now, -1)}
        on={day}
      />
    </Sheet>
  )

  if (!focus && !entries.length)
    return (
      <View style={[center, { paddingVertical: 35, gap: 15 }]}>
        <View style={[center, { height: 66, width: 66, borderRadius: 33, backgroundColor: lilac }]}>
          <History size={29} color={accent} />
        </View>
        <T f="h" size={25} heading={2}>
          What you’ve worn
        </T>
        <T color={muted} size={15} style={{ textAlign: 'center', maxWidth: 345, lineHeight: 22 }}>
          {own
            ? 'Tap “Wear today” on an outfit. Your history helps us rotate pieces and find matches for your favorites.'
            : 'Add a few clothes you own. Then tap “Wear today” on an outfit to start your history.'}
        </T>
        {own ? (
          <Action label="See today’s looks" on={today} icon={Shirt} />
        ) : (
          <Action label="Pick basics" on={basics} icon={Shirt} />
        )}
        {logDay}
        {dayPicker}
      </View>
    )
  const side = !focus && favorites.length > 0
  return (
    <View style={{ gap: 20 }}>
      <View style={[spread, { gap: 12 }]}>
        <View style={{ gap: 5, flex: 1 }}>
          <T size={compact ? 24 : 30} f="h" heading={2}>
            {focus?.name ?? 'Wear history'}
          </T>
          <T color={muted} size={14} style={{ lineHeight: 20 }}>
            {focus
              ? costs(data, focus, stats.get(focus.id)?.days ?? 0)
              : month || 'Each piece counts once per day, even if you change outfits.'}
          </T>
        </View>
        {focus && (
          <Action label="Show all" secondary on={clear} style={{ height: 44, paddingHorizontal: 13 }} />
        )}
        {logDay}
      </View>
      {!focus && resting.length > 0 && (
        <Tap
          label={'See ' + resting.length + ' not worn in ' + restingDays + ' days'}
          on={rest}
          style={[row, { gap: 13, padding: 12, borderRadius: 16, backgroundColor: lilac }]}
          hover={{ backgroundColor: '#e8dff8' }}
        >
          <View style={row}>
            {resting.slice(0, 3).map((item, i) => (
              <View
                key={item.id}
                style={{
                  width: 40,
                  height: 44,
                  padding: 4,
                  marginLeft: i ? -9 : 0,
                  borderRadius: 11,
                  borderWidth: 1,
                  borderColor: '#e1d3f6',
                  backgroundColor: 'white',
                }}
              >
                <Photo item={item} thumbnail />
              </View>
            ))}
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <T f="s" size={15}>
              Give these a turn
            </T>
            <T size={14} color={muted} style={{ lineHeight: 19 }}>
              {resting.length} {resting.length === 1 ? 'piece' : 'pieces'} not worn in {restingDays} days
            </T>
          </View>
          <ChevronRight size={17} color={accent} />
        </Tap>
      )}
      {!entries.length ? (
        <View style={[center, { paddingVertical: 28, gap: 12 }]}>
          <History color={muted} size={25} />
          <T f="s" size={16} style={{ textAlign: 'center' }}>
            No wears for this piece
          </T>
          {!history.length && <Action label="See today’s looks" on={today} icon={Shirt} />}
        </View>
      ) : (
        <View
          style={{
            flexDirection: inline ? 'column' : 'row-reverse',
            gap: inline ? 18 : 36,
            alignItems: inline ? 'stretch' : 'flex-start',
          }}
        >
          {side && (
            <View style={!inline && { width: '31%' }}>
              <MostWorn data={data} select={select} favorites={favorites} inline={inline} />
            </View>
          )}
          <View style={[!inline && { flex: 1 }, { gap: 8 }]}>
            {entries.slice(0, limit).map(renderRow)}
            {entries.length > limit && (
              <Action label="Show earlier outfits" secondary on={() => more(limit + 12)} />
            )}
          </View>
        </View>
      )}
      {dayPicker}
      {!!worn && (
        <WornPieces entry={worn} items={pieces(worn)} select={select} close={() => show(undefined)} />
      )}
    </View>
  )
}
