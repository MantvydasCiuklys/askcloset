import React, { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { View, ScrollView, Platform, type ViewStyle, useWindowDimensions } from 'react-native'
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  SlidersHorizontal,
  Heart,
  WashingMachine,
  X,
  Shirt,
  type LucideIcon,
} from 'lucide-react-native'
import {
  Action,
  T,
  Tap,
  Round,
  Sheet,
  SheetFooter,
  Tags,
  ink,
  muted,
  accent,
  tile,
  line,
  center,
  row,
  spread,
  lilac,
} from './ui'
import { basicColors } from './basicColors'
import {
  afterWardrobeChange,
  browseWardrobe,
  searchWardrobe,
  wardrobeColors,
  type WardrobeFilters,
} from './wardrobeFilters'
import { LaundrySheet, WardrobeGrid, WardrobeSearch } from './WardrobeGrid'
import {
  Data,
  Piece,
  categories,
  Look,
  localDate,
  partOf,
  styles,
  type Category,
  wardrobeHint,
} from './stylist'
import { Collage } from './Outfit'
export function Empty({
  icon: I,
  title,
  body,
  on,
  label,
}: {
  icon: LucideIcon
  title: string
  body: string
  on: () => void
  label: string
}) {
  return (
    <View style={[center, { paddingVertical: 58, gap: 12 }]}>
      <View style={[center, { width: 64, height: 64, borderRadius: 42, backgroundColor: lilac }]}>
        <I color={accent} size={28} strokeWidth={1.6} />
      </View>
      <T f="h" size={29}>
        {title}
      </T>
      <T color={muted} style={{ textAlign: 'center', maxWidth: 360, lineHeight: 22 }}>
        {body}
      </T>
      <Action on={on} label={label} style={{ marginTop: 8 }} />
    </View>
  )
}

type CategoryName = Category | 'All'

function CategoryStrip({
  strip,
  category,
  select,
  names,
  dirtyCount,
  canManage,
  laundry,
  toggleLaundry,
}: {
  strip: React.RefObject<ScrollView | null>
  category: CategoryName
  select: (next: CategoryName) => void
  names: Category[]
  dirtyCount: number
  canManage: boolean
  laundry: boolean
  toggleLaundry: () => void
}) {
  const [offset, setOffset] = useState(0)
  const [width, setWidth] = useState(0)
  const [length, setLength] = useState(0)
  const overflow = width > 0 && length > width + 1
  const viewport = width - (overflow ? 38 : 0) - (offset >= 1 ? 38 : 0)
  const atStart = offset < 1
  const atEnd = offset + viewport >= length - 1
  const step = Math.max(130, viewport - 64)
  const move = (delta: number) =>
    strip.current?.scrollTo({ x: Math.max(0, offset + delta), animated: true })
  const laundryButton = (
    <Tap
      label="Laundry"
      on={toggleLaundry}
      selected={laundry}
      style={[
        row,
        {
          gap: 6,
          height: 38,
          paddingHorizontal: 13,
          borderRadius: 22,
          backgroundColor: laundry ? ink : dirtyCount ? lilac : tile,
        },
      ]}
    >
      <WashingMachine size={16} color={laundry ? 'white' : dirtyCount ? accent : ink} />
      <T f="m" size={14} color={laundry ? 'white' : dirtyCount ? accent : ink}>
        {dirtyCount ? 'In laundry · ' + dirtyCount : 'Laundry'}
      </T>
    </Tap>
  )
  return (
    <View style={[row, { gap: 2 }]} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      {overflow && !atStart && (
        <Tap
          label="Previous categories"
          on={() => move(-step)}
          style={[center, { width: 36, height: 38 }]}
        >
          <ChevronLeft size={18} color={ink} />
        </Tap>
      )}
      <ScrollView
        ref={strip}
        horizontal
        keyboardShouldPersistTaps="handled"
        showsHorizontalScrollIndicator={false}
        style={
          Platform.OS === 'web' && overflow
            ? ({
                maskImage: `linear-gradient(to right, ${atStart ? 'black' : 'transparent'}, black 18px, black calc(100% - 18px), ${atEnd ? 'black' : 'transparent'})`,
              } as ViewStyle)
            : undefined
        }
        onContentSizeChange={setLength}
        onScroll={({ nativeEvent }) => setOffset(nativeEvent.contentOffset.x)}
        scrollEventThrottle={32}
        contentContainerStyle={[row, { gap: 7, paddingVertical: 2 }]}
      >
        <FilterPill
          name="All"
          selected={category === 'All' && !laundry}
          on={() => {
            select('All')
            if (laundry) toggleLaundry()
          }}
        />
        {dirtyCount > 0 && laundryButton}
        {names.map((name) => (
          <FilterPill
            key={name}
            name={name}
            selected={category === name}
            on={() => select(category === name ? 'All' : name)}
          />
        ))}
        {!dirtyCount && !canManage && laundryButton}
      </ScrollView>
      {overflow && (
        <Tap
          label="Next categories"
          on={() => move(step)}
          disabled={atEnd}
          style={[center, { width: 36, height: 38 }]}
        >
          <ChevronRight size={18} color={ink} />
        </Tap>
      )}
    </View>
  )
}

function FilterPill({
  name,
  selected,
  on,
  color,
}: {
  name: string
  selected: boolean
  on: () => void
  color?: string
}) {
  return (
    <Tap
      label={name}
      selected={selected}
      on={on}
      hover={{ borderColor: accent }}
      style={[
        row,
        {
          minHeight: 38,
          borderRadius: 24,
          borderWidth: 1,
          borderColor: selected ? ink : line,
          backgroundColor: selected ? ink : 'white',
          paddingHorizontal: 14,
          gap: 7,
          maxWidth: '100%',
        },
      ]}
    >
      {!!color && (
        <View
          style={{
            width: 15,
            height: 15,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: selected ? '#ffffff66' : '#25132624',
            backgroundColor: color,
          }}
        />
      )}
      <T lines={1} size={14} f="m" color={selected ? 'white' : ink} style={{ flexShrink: 1 }}>
        {name}
      </T>
    </Tap>
  )
}

const swatches = new Map(Object.entries(basicColors).map(([name, value]) => [name.toLowerCase(), value]))

function WardrobeOptions({
  items,
  query,
  category,
  filters,
  apply,
  close,
}: {
  items: Piece[]
  query: string
  category: CategoryName
  filters: WardrobeFilters
  apply: (next: WardrobeFilters) => void
  close: () => void
}) {
  const [draft, setDraft] = useState(filters)
  const count = browseWardrobe(items, category, query, draft).length
  const colors = wardrobeColors(items)
  const choices = styles.filter((s) => items.some((p) => p.style === s))
  return (
    <Sheet title="Filter & sort" close={close} width={532}>
      <View style={{ gap: 10 }}>
        <T f="s">Availability</T>
        <Tags
          active={draft.availability ?? 'Any'}
          list={['Any', 'Ready to wear', 'In laundry']}
          on={(value) => setDraft({ ...draft, availability: value === 'Any' ? undefined : value })}
        />
      </View>
      {!!colors.length && (
        <View style={{ gap: 10 }}>
          <T f="s">Color</T>
          <View style={[row, { flexWrap: 'wrap', gap: 8 }]}>
            {colors.map((name) => (
              <FilterPill
                key={name}
                name={name}
                selected={draft.color === name}
                color={swatches.get(name.toLowerCase())}
                on={() => setDraft({ ...draft, color: draft.color === name ? undefined : name })}
              />
            ))}
          </View>
        </View>
      )}
      {!!choices.length && (
        <View style={{ gap: 10 }}>
          <T f="s">Style</T>
          <View style={[row, { flexWrap: 'wrap', gap: 8 }]}>
            {choices.map((name) => (
              <FilterPill
                key={name}
                name={name}
                selected={draft.style === name}
                on={() => setDraft({ ...draft, style: draft.style === name ? undefined : name })}
              />
            ))}
          </View>
        </View>
      )}
      <View style={{ gap: 10 }}>
        <T f="s">Sort by</T>
        <Tags
          list={['Recently added', 'Name A–Z']}
          active={draft.sort ?? 'Recently added'}
          on={(name) => setDraft({ ...draft, sort: name === 'Name A–Z' ? name : undefined })}
        />
      </View>
      <SheetFooter>
        <View style={[row, { gap: 17 }]}>
          <Tap
            label="Reset filters"
            on={() => setDraft({})}
            style={[center, { minHeight: 44, paddingHorizontal: 9 }]}
          >
            <T color={accent} f="s">
              Reset
            </T>
          </Tap>
          <Action
            label={'Show ' + count + (count === 1 ? ' item' : ' items')}
            disabled={!count}
            on={() => apply(draft)}
            style={{ flex: 1, paddingHorizontal: 10 }}
          />
        </View>
      </SheetFooter>
    </Sheet>
  )
}

export function Clothes({
  items,
  onItem,
  onAll,
  onAdd,
  onLaundry,
  onOutfits,
  sample = false,
}: {
  items: Piece[]
  onItem: (p: Piece) => void
  onAll?: () => void
  onAdd: () => void
  onLaundry?: (ids: string[], laundry: boolean) => void
  onOutfits?: () => void
  sample?: boolean
}) {
  const strip = useRef<ScrollView>(null)
  const [category, select] = useState<CategoryName>('All')
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<WardrobeFilters>({})
  const [editing, edit] = useState(false)
  const [managing, manage] = useState<'select' | 'restore'>()
  const { width: w } = useWindowDimensions()
  const small = w < 600
  const cols =
    w >= 1020 ? 6 : w >= 800 ? 5 : w >= 560 ? 4 : onAll || (w >= 360 && items.length >= 5) ? 3 : 2
  const { visible, closeMatches } = useMemo(
    () =>
      onAll
        ? { visible: items.slice(0, cols), closeMatches: false }
        : searchWardrobe(items, category, query, filters),
    [onAll, items, cols, category, query, filters],
  )
  const active = Object.entries(filters).filter(([, label]) => !!label)
  const filtered = !!(query.trim() || category !== 'All' || active.length)
  const dirtyCount = items.filter((p) => p.laundry).length
  const inLaundry = filters.availability === 'In laundry'
  const personal = !sample && !onAll
  const previous = useRef(items)
  useLayoutEffect(() => {
    const before = previous.current
    previous.current = items
    if (!personal || !filtered || before === items) return
    const next = afterWardrobeChange(before, items, category, query, filters, visible)
    if (!next) return
    if (next.category !== category) strip.current?.scrollTo({ x: 0, animated: false })
    select(next.category)
    setQuery(next.query)
    setFilters(next.filters)
  }, [items, personal, filtered, category, query, filters, visible])
  const stacked = personal && (w < 380 || (w < 414 && items.length >= 1000))
  const tiny = personal && items.length <= 5 && !filtered
  // Don't ask for another photo of a garment that's just in the wash.
  const hint = tiny ? wardrobeHint(items.map((item) => ({ ...item, laundry: false }))) : undefined
  const needsLaundry =
    tiny &&
    !!onLaundry &&
    dirtyCount > 0 &&
    (dirtyCount === items.length || (!hint && !!wardrobeHint(items)))
  const names = categories.filter((name) => category === name || items.some((p) => p.category === name))
  const chips = active.filter(([key]) => key !== 'availability' || !inLaundry || !dirtyCount)
  const guide = !tiny
    ? undefined
    : needsLaundry
      ? {
          label: 'Review laundry',
          icon: WashingMachine,
          text: 'Mark pieces clean to use them in outfits again.',
          on: () => manage('restore'),
        }
      : hint
        ? { label: 'Complete an outfit', icon: Shirt, text: hint, on: onAdd }
        : onOutfits && {
            label: 'See outfit ideas',
            icon: Sparkles,
            text: 'See outfit ideas with these pieces.',
            on: onOutfits,
          }
  // The tabs manage availability. Preserve the rest of the user's filters.
  const laundryScope = useMemo(
    () =>
      managing && filters.availability && !closeMatches
        ? browseWardrobe(items, category, query, { ...filters, availability: undefined })
        : visible,
    [managing, items, category, query, filters, visible, closeMatches],
  )
  const count =
    visible.length !== items.length
      ? visible.length + ' of ' + items.length
      : items.length + (items.length === 1 ? ' item' : ' items')
  function reset() {
    strip.current?.scrollTo({ x: 0, animated: false })
    select('All')
    setQuery('')
    setFilters({})
  }
  function toggleLaundry() {
    setFilters({ ...filters, availability: inLaundry ? undefined : 'In laundry' })
  }
  const laundryControl = personal && onLaundry && (
    <Tap
      on={() => manage('select')}
      label="Manage laundry"
      disabled={!visible.length}
      style={[
        row,
        center,
        {
          paddingHorizontal: small ? 6 : 13,
          gap: 6,
          minHeight: 44,
          borderRadius: 15,
          backgroundColor: small ? undefined : tile,
        },
      ]}
    >
      <WashingMachine size={17} color={accent} />
      <T f="s" size={14} color={accent}>
        Laundry
      </T>
    </Tap>
  )
  return (
    <View style={{ marginTop: onAll ? (small ? 28 : 30) : 0, gap: small ? (onAll ? 16 : 12) : 17 }}>
      <View style={[spread, { flexWrap: 'wrap', gap: 12 }]}>
        <View
          style={[spread, { gap: 9, maxWidth: '100%', width: w < 920 || onAll ? '100%' : undefined }]}
        >
          <View style={[{ flexShrink: 1 }, !stacked && row, { gap: stacked ? 0 : small ? 8 : 13 }]}>
            <T
              size={onAll ? (small ? 23 : 28) : small ? (w < 365 ? 24 : 30) : 41}
              f="h"
              style={{ flexShrink: 1 }}
            >
              {sample ? 'Sample wardrobe' : onAll ? 'Recently added' : 'My wardrobe'}
            </T>
            {!onAll && (
              <T color={muted} size={small ? 13 : 14}>
                {count}
              </T>
            )}
          </View>
          {onAll ? (
            <Tap label="View wardrobe" on={onAll} style={[row, { gap: 8, minHeight: 40 }]}>
              <T f="m" size={small ? 13 : 15}>
                {small ? 'View all' : 'View wardrobe'}
              </T>
              <ArrowRight size={17} color={ink} strokeWidth={1.7} />
            </Tap>
          ) : w < 920 ? (
            laundryControl
          ) : null}
        </View>
        {!onAll && (
          <View style={[row, { gap: 8, width: w < 920 ? '100%' : 455 }]}>
            <WardrobeSearch query={query} change={setQuery} />
            <Tap
              label="Filter and sort wardrobe"
              on={() => edit(true)}
              style={[
                row,
                center,
                {
                  height: 44,
                  gap: 7,
                  paddingHorizontal: w < 360 ? 12 : 14,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: active.length ? lilac : line,
                  backgroundColor: active.length ? lilac : 'white',
                },
              ]}
            >
              <SlidersHorizontal size={17} color={active.length ? accent : ink} />
              {w >= 360 && (
                <T f="m" size={14} color={active.length ? accent : ink}>
                  Filters
                </T>
              )}
            </Tap>
            {w >= 920 && laundryControl}
          </View>
        )}
      </View>
      {!onAll && (items.length > 3 || (!!dirtyCount && !needsLaundry) || category !== 'All') && (
        <CategoryStrip
          strip={strip}
          category={category}
          select={select}
          names={names}
          dirtyCount={dirtyCount}
          canManage={!!onLaundry && !!personal}
          laundry={inLaundry}
          toggleLaundry={toggleLaundry}
        />
      )}
      {!!chips.length && (
        <View style={[row, { gap: 7, flexWrap: 'wrap' }]}>
          {chips.map(([key, label]) => (
            <Tap
              key={key}
              label={'Remove ' + label + ' filter'}
              on={() => setFilters({ ...filters, [key]: undefined })}
              style={[
                row,
                {
                  paddingHorizontal: 11,
                  minHeight: 34,
                  borderRadius: 17,
                  backgroundColor: lilac,
                  gap: 7,
                  maxWidth: '100%',
                },
              ]}
            >
              <T lines={1} size={13} f="m" color={accent} style={{ flexShrink: 1 }}>
                {label}
              </T>
              <X size={14} color={accent} />
            </Tap>
          ))}
          {(active.length > 1 || !!query || category !== 'All') && (
            <Tap
              label="Reset wardrobe"
              on={reset}
              style={[center, { paddingHorizontal: 8, minHeight: 34 }]}
            >
              <T f="s" color={accent} size={13}>
                Clear all
              </T>
            </Tap>
          )}
        </View>
      )}
      {closeMatches && (
        <T color={muted} size={14}>
          Showing close matches for your search.
        </T>
      )}
      {guide && (
        <Tap
          label={guide.label}
          on={guide.on}
          style={[row, { gap: 12, padding: 14, borderRadius: 15, backgroundColor: lilac }]}
        >
          <guide.icon size={19} color={accent} />
          <T size={14} style={{ flex: 1, lineHeight: 20 }} f="m">
            {guide.text}
          </T>
          <ArrowRight size={18} color={accent} />
        </Tap>
      )}
      {editing && (
        <WardrobeOptions
          items={items}
          query={query}
          category={category}
          filters={filters}
          apply={(next) => {
            setFilters(next)
            edit(false)
          }}
          close={() => edit(false)}
        />
      )}
      {managing && onLaundry && (
        <LaundrySheet
          items={items}
          filtered={laundryScope}
          restore={managing === 'restore' || inLaundry}
          close={() => manage(undefined)}
          onApply={(ids, laundry) => {
            manage(undefined)
            const moved = new Set(ids)
            if (filters.availability && visible.every((p) => moved.has(p.id))) {
              setFilters({ ...filters, availability: undefined })
            }
            onLaundry(ids, laundry)
          }}
        />
      )}
      {visible.length ? (
        <WardrobeGrid
          items={visible}
          onItem={onItem}
          columns={cols}
          preview={!!onAll}
          onAdd={tiny ? onAdd : undefined}
          pageKey={JSON.stringify([query, category, filters])}
        />
      ) : (
        <View style={[center, { paddingVertical: small ? 6 : 32, gap: 8 }]}>
          <T f="h" size={26}>
            No matches
          </T>
          <T size={14} color={muted} style={{ textAlign: 'center' }}>
            {inLaundry && !dirtyCount
              ? 'All your clothes are clean.'
              : query.trim()
                ? 'Try a color, fabric or item name.'
                : 'Try another category or remove a filter.'}
          </T>
          <Action label="Clear filters" on={reset} style={{ marginTop: 6 }} />
        </View>
      )}
    </View>
  )
}

export function Saved({
  data,
  view,
  unsave,
  go,
}: {
  data: Data
  view: (l: Look) => void
  unsave: (l: Look) => void
  go: () => void
}) {
  const { width } = useWindowDimensions()
  const cols = width < 620 ? 1 : width < 960 ? 2 : 3
  return (
    <View style={{ gap: 22 }}>
      {!data.saved.length && (
        <Empty
          icon={Heart}
          title="Keep your best looks"
          body="Tap the heart on any outfit to find it here."
          label="Discover outfits"
          on={go}
        />
      )}
      {Array.from({ length: Math.ceil(data.saved.length / cols) }, (_, r) => (
        <View key={r} style={[row, { gap: 22 }]}>
          {Array.from({ length: cols }, (_, i) => {
            const idx = r * cols + i,
              l = data.saved[idx]
            return l ? (
              <View key={idx} style={{ flex: 1 }}>
                <Tap
                  label={l.title}
                  on={() => view(l)}
                  style={{ gap: 10 }}
                  hover={{ transform: [{ translateY: -3 }] }}
                >
                  <Collage
                    items={partOf(data.items, l)}
                    tint={idx}
                    style={{ aspectRatio: 1.35, width: '100%', borderRadius: 20 }}
                  />
                  <View style={spread}>
                    <T f="h" size={22} lines={1} style={{ flexShrink: 1, marginRight: 9 }}>
                      {l.title}
                    </T>
                    <T color={muted} size={14}>
                      {l.occasion}
                    </T>
                  </View>
                </Tap>
                <View style={{ position: 'absolute', top: 12, right: 12 }}>
                  <Round
                    label="Unsave outfit"
                    icon={Heart}
                    active
                    fill
                    on={() => unsave(l)}
                    size={35}
                    glyph={18}
                    plain
                  />
                </View>
              </View>
            ) : (
              <View key={idx} style={{ flex: 1 }} />
            )
          })}
        </View>
      ))}
    </View>
  )
}

export function Calendar({
  data,
  selected,
  on,
  maxHeight,
  duration = 1,
}: {
  data: Data
  selected: string
  on: (s: string) => void
  maxHeight?: number
  duration?: number
}) {
  const [month, change] = useState(() => new Date(selected + 'T12:00:00'))
  const year = month.getFullYear(),
    m = month.getMonth()
  const offset = (new Date(year, m, 1).getDay() + 6) % 7
  const length = new Date(year, m + 1, 0).getDate()
  const rows = Math.ceil((length + offset) / 7)
  const dense = maxHeight !== undefined && maxHeight < rows * 44 + 76
  const dayHeight = dense ? Math.max(32, Math.min(44, Math.floor((maxHeight - 64) / rows))) : 44
  const diameter = Math.min(dayHeight - 2, 38)
  const last = new Date(selected + 'T12:00:00')
  last.setDate(last.getDate() + duration - 1)
  const end = localDate(last)
  const today = localDate()
  return (
    <View style={{ gap: dense ? 8 : 14 }}>
      <View style={spread}>
        <Round
          icon={ChevronLeft}
          label="Previous month"
          on={() => change(new Date(year, m - 1, 1))}
          size={35}
        />
        <T size={17} f="s">
          {month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
        </T>
        <Round
          icon={ChevronRight}
          label="Next month"
          on={() => change(new Date(year, m + 1, 1))}
          size={35}
        />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((s) => (
          <T
            key={s}
            size={13}
            color={muted}
            style={{ width: '14.28%', textAlign: 'center', marginBottom: dense ? 5 : 10 }}
          >
            {s}
          </T>
        ))}
        {Array.from({ length: length + offset }, (_, i) => {
          const d = i + 1 - offset,
            date = localDate(new Date(year, m, d))
          const active = date === selected
          const highlight = duration > 1 ? date > selected && date <= end : date === today
          return d < 1 ? (
            <View key={date} style={{ width: '14.28%' }} />
          ) : (
            <Tap
              key={date}
              on={() => on(date)}
              label={date}
              selected={active}
              style={[center, { width: '14.28%', height: dayHeight }]}
            >
              <View
                style={[
                  center,
                  {
                    borderRadius: 40,
                    height: diameter,
                    width: diameter,
                    backgroundColor: active ? ink : highlight ? lilac : 'white',
                  },
                ]}
              >
                <T size={dense ? 14 : 15} f="m" color={active ? 'white' : ink}>
                  {d}
                </T>
                {data.plan[date] && (
                  <View
                    style={{
                      position: 'absolute',
                      bottom: dense ? 2 : 3,
                      height: dense ? 4 : 5,
                      width: dense ? 4 : 5,
                      borderRadius: 6,
                      backgroundColor: '#ae8af1',
                    }}
                  />
                )}
              </View>
            </Tap>
          )
        })}
      </View>
    </View>
  )
}
