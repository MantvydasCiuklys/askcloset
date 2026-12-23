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
import { useReducedMotion } from './motion'
import {
  afterWardrobeChange,
  browseWardrobe,
  coversResting,
  restingLabel,
  searchWardrobe,
  wardrobeColors,
  type WardrobeFilters,
  type WearLog,
} from './wardrobeFilters'
import { LaundrySheet, WardrobeGrid, WardrobeSearch } from './WardrobeGrid'
import { Data, Piece, categories, Look, styles, type Category, localDate, wardrobeHint } from './stylist'
import { SavedOutfits } from './SavedOutfits'
import { neededFor } from './planDates'
import { PriceListSheet } from './PriceList'
import { WardrobeOverviewSheet } from './WardrobeOverview'
import { firstWear, wearStats } from './wear'
export function Empty({
  icon: I,
  title,
  body,
  on,
  label,
  children,
}: {
  icon: LucideIcon
  title: string
  body: string
  on: () => void
  label: string
  children?: React.ReactNode
}) {
  return (
    <View style={[center, { paddingVertical: 58, gap: 12 }]}>
      <View style={[center, { width: 64, height: 64, borderRadius: 42, backgroundColor: lilac }]}>
        <I color={accent} size={28} strokeWidth={1.6} />
      </View>
      <T f="h" size={29} heading={2}>
        {title}
      </T>
      <T color={muted} style={{ textAlign: 'center', maxWidth: 360, lineHeight: 22 }}>
        {body}
      </T>
      <Action on={on} label={label} style={{ marginTop: 8 }} />
      {children}
    </View>
  )
}

type CategoryName = Category | 'All'

const fade = 18
// Match the web outline and its offset without shifting the grid alignment.
const focusPadding = Platform.OS === 'web' ? 5 : 0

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
  const reduced = useReducedMotion()
  const overflow = width > 0 && length > width + 2 * focusPadding + 1
  const atStart = offset < 1
  // Keep the web viewport stable when revealing the first clipped category.
  const previous = overflow && (Platform.OS === 'web' || !atStart)
  const viewport = width - (overflow ? 38 : 0) - (previous ? 38 : 0)
  const atEnd = offset + viewport >= length - 1
  const step = Math.max(130, viewport - 64)
  useLayoutEffect(() => {
    if (Platform.OS !== 'web' || !overflow) return
    const rail: HTMLElement | undefined = strip.current?.getScrollableNode()
    if (!rail) return
    // Browsers can leave a focused pill partially visible behind the fade.
    // Wait for pointer release so moving the target never cancels the tap.
    const reveal = (event?: Event) => {
      const target = event?.target ?? document.activeElement
      if (!(target instanceof Element) || !rail.contains(target)) return
      const pill = target.closest('[role="button"]')
      if (!pill || (event?.type !== 'click' && !pill.matches(':focus-visible'))) return
      const bounds = rail.getBoundingClientRect()
      const box = pill.getBoundingClientRect()
      const inset = fade + focusPadding
      if (
        (rail.scrollLeft > 0 && box.left < bounds.left + inset) ||
        (rail.scrollLeft + rail.clientWidth < rail.scrollWidth && box.right > bounds.right - inset)
      )
        rail.scrollLeft += box.left + box.width / 2 - (bounds.left + bounds.width / 2)
    }
    reveal()
    rail.addEventListener('focusin', reveal)
    rail.addEventListener('click', reveal)
    return () => {
      rail.removeEventListener('focusin', reveal)
      rail.removeEventListener('click', reveal)
    }
  }, [strip, overflow, width, length])
  function move(delta: number) {
    const x = Math.max(0, offset + delta)
    const keyboard = Platform.OS === 'web' && document.activeElement?.matches(':focus-visible')
    strip.current?.scrollTo({ x, animated: !keyboard && !reduced })
    // A disabled arrow loses focus. Hand it to the newly revealed end pill.
    if (keyboard && (x === 0 || x + viewport >= length - 1)) {
      const rail: HTMLElement | undefined = strip.current?.getScrollableNode()
      const pills = rail?.querySelectorAll<HTMLElement>('[role="button"]')
      if (pills?.length) pills[x === 0 ? 0 : pills.length - 1].focus({ preventScroll: true })
    }
  }
  const laundryButton = (
    <Tap
      label="Laundry"
      hint={dirtyCount ? dirtyCount + ' in laundry' : undefined}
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
      {previous && (
        <Tap
          label="Previous categories"
          disabled={atStart}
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
          Platform.OS === 'web'
            ? ({
                marginVertical: 2 - focusPadding,
                marginHorizontal: overflow ? 0 : -focusPadding,
                maskImage: overflow
                  ? `linear-gradient(to right, ${atStart ? 'black' : 'transparent'}, black ${fade}px, black calc(100% - ${fade}px), ${atEnd ? 'black' : 'transparent'})`
                  : undefined,
              } as ViewStyle)
            : undefined
        }
        onContentSizeChange={setLength}
        onScroll={({ nativeEvent }) => setOffset(nativeEvent.contentOffset.x)}
        scrollEventThrottle={32}
        contentContainerStyle={[
          row,
          { gap: 7, paddingHorizontal: focusPadding, paddingVertical: focusPadding || 2 },
        ]}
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
  wears,
  resting,
}: {
  wears: WearLog
  resting: boolean
  items: Piece[]
  query: string
  category: CategoryName
  filters: WardrobeFilters
  apply: (next: WardrobeFilters) => void
  close: () => void
}) {
  const [draft, setDraft] = useState(filters)
  const count = browseWardrobe(items, category, query, draft, wears).length
  const colors = wardrobeColors(items)
  const choices = styles.filter((s) => items.some((p) => p.style === s))
  return (
    <Sheet title="Filter & sort" close={close} width={532}>
      <View style={{ gap: 10 }}>
        <T f="s">Availability</T>
        <Tags
          active={draft.availability ?? 'Any'}
          list={[
            'Any',
            'Ready to wear',
            'In laundry',
            ...(items.some((p) => p.stored) ? (['Put away'] as const) : []),
          ]}
          on={(value) => setDraft({ ...draft, availability: value === 'Any' ? undefined : value })}
        />
      </View>
      {resting && (
        <View style={{ gap: 10 }}>
          <T f="s">Last worn</T>
          <Tags
            active={draft.worn ?? 'Any time'}
            list={['Any time', restingLabel]}
            on={(value) => setDraft({ ...draft, worn: value === restingLabel ? value : undefined })}
          />
        </View>
      )}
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
          list={['Recently added', 'Name A–Z', ...(wears.size ? ['Most worn', 'Least worn'] : [])]}
          active={draft.sort ?? 'Recently added'}
          on={(name) => setDraft({ ...draft, sort: name === 'Recently added' ? undefined : name })}
        />
      </View>
      <SheetFooter>
        <View style={[row, { gap: 17 }]}>
          <Tap
            label="Reset filters"
            disabled={!Object.values(draft).some(Boolean)}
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
  onPrices,
  onOutfits,
  sample = false,
  heading = false,
  worn,
  overview,
  initialFilters = {},
}: {
  // The whole wardrobe, when its totals can be opened from the count.
  overview?: Data
  worn?: Data['worn']
  initialFilters?: WardrobeFilters
  items: Piece[]
  onItem: (p: Piece) => void
  onAll?: () => void
  onAdd: () => void
  onLaundry?: (ids: string[], laundry: boolean) => void
  onPrices?: (prices: Map<string, number>) => void
  onOutfits?: () => void
  sample?: boolean
  heading?: boolean
}) {
  const strip = useRef<ScrollView>(null)
  const [category, select] = useState<CategoryName>('All')
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState(initialFilters)
  const [editing, edit] = useState(false)
  const [totals, showTotals] = useState(false)
  const [pricing, showPrices] = useState(false)
  const [managing, manage] = useState<'select' | 'restore'>()
  const { width: w } = useWindowDimensions()
  const small = w < 600
  const cols =
    w >= 1020 ? 6 : w >= 800 ? 5 : w >= 560 ? 4 : onAll || (w >= 360 && items.length >= 5) ? 3 : 2
  const wears = useMemo(() => wearStats(worn, localDate()), [worn])
  const { visible, closeMatches } = useMemo(
    () =>
      onAll
        ? { visible: items.slice(0, cols), closeMatches: false }
        : searchWardrobe(items, category, query, filters, wears),
    [onAll, items, cols, category, query, filters, wears],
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
  const stacked = personal && (w < 380 || (w < 414 && items.length >= 100))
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
        ? browseWardrobe(items, category, query, { ...filters, availability: undefined }, wears)
        : visible,
    [managing, items, category, query, filters, visible, closeMatches, wears],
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
  // Name what the button undoes: a search, the laundry view or real filters.
  const narrowed = category !== 'All' || Object.values(filters).some(Boolean)
  const clearLabel =
    inLaundry && !dirtyCount
      ? 'Show all clothes'
      : query.trim() && !narrowed
        ? 'Clear search'
        : 'Clear filters'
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
              heading={heading || (!!onAll && 2)}
              size={onAll ? (small ? 23 : 28) : small ? (w < 365 ? 24 : 30) : 41}
              f="h"
              style={{ flexShrink: 1 }}
            >
              {sample ? 'Sample wardrobe' : onAll ? 'Recently added' : 'My wardrobe'}
            </T>
            {!onAll && (
              <View accessibilityLiveRegion="polite">
                {overview && !filtered ? (
                  <Tap
                    label={'Wardrobe overview, ' + count}
                    on={() => showTotals(true)}
                    style={[row, { gap: 2, minHeight: stacked ? 30 : 44 }]}
                  >
                    <T f="m" color={accent} size={small ? 13 : 14}>
                      {count}
                    </T>
                    <ChevronRight size={15} color={accent} />
                  </Tap>
                ) : (
                  <T color={muted} size={small ? 13 : 14}>
                    {count}
                  </T>
                )}
              </View>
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
      {totals && overview && (
        <WardrobeOverviewSheet
          data={overview}
          items={items}
          close={() => showTotals(false)}
          category={(name) => {
            showTotals(false)
            select(name)
          }}
          color={(name) => {
            showTotals(false)
            setFilters({ color: name })
          }}
          price={() => {
            showTotals(false)
            showPrices(true)
          }}
          resting={() => {
            showTotals(false)
            select('All')
            setFilters({ worn: restingLabel, sort: 'Least worn' })
          }}
          select={(item) => {
            showTotals(false)
            onItem(item)
          }}
        />
      )}
      {pricing && overview && (
        <PriceListSheet
          data={overview}
          items={items}
          close={() => showPrices(false)}
          save={(prices) => {
            showPrices(false)
            onPrices?.(prices)
          }}
        />
      )}
      {editing && (
        <WardrobeOptions
          items={items}
          query={query}
          category={category}
          filters={filters}
          wears={wears}
          resting={!!filters.worn || coversResting(wears, firstWear(worn), localDate())}
          apply={(next) => {
            setFilters(next)
            edit(false)
          }}
          close={() => edit(false)}
        />
      )}
      {managing && onLaundry && (
        <LaundrySheet
          items={items.filter((p) => !p.stored)}
          filtered={laundryScope.filter((p) => !p.stored)}
          restore={managing === 'restore' || inLaundry}
          needed={overview && neededFor(overview, localDate())}
          wears={wears}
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
          <Action label={clearLabel} on={reset} style={{ marginTop: 6 }} />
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
  basics,
  create,
}: {
  data: Data
  view: (l: Look) => void
  unsave: (l: Look) => void
  go: () => void
  basics: () => void
  create?: React.ReactNode
}) {
  // Without clothes there is no outfit to discover or create yet.
  const start = !data.items.length
  return (
    <SavedOutfits
      data={data}
      view={view}
      unsave={unsave}
      empty={
        <Empty
          icon={Heart}
          title="Keep your best looks"
          body={
            start
              ? 'Add a few clothes, then tap the heart on any outfit to find it here.'
              : 'Tap the heart on any outfit to find it here.'
          }
          label={start ? 'Pick basics' : 'Discover outfits'}
          on={start ? basics : go}
        >
          {!start && create}
        </Empty>
      }
    />
  )
}

export { Calendar } from './Calendar'
