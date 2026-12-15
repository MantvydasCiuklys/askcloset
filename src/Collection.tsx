import React, { useRef, useState } from 'react'
import { View, TextInput, ScrollView, Platform, type ViewStyle, useWindowDimensions } from 'react-native'
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Search,
  SlidersHorizontal,
  Heart,
  WashingMachine,
  CalendarPlus,
  CalendarMinus,
  X,
  Shirt,
  type LucideIcon,
} from 'lucide-react-native'
import {
  Action,
  Photo,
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
  font,
  lilac,
} from './ui'
import { basicColors } from './basicColors'
import { browseWardrobe, wardrobeColors, type WardrobeFilters } from './wardrobeFilters'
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
  laundry,
  toggleLaundry,
}: {
  strip: React.RefObject<ScrollView | null>
  category: CategoryName
  select: (next: CategoryName) => void
  laundry: boolean
  toggleLaundry: () => void
}) {
  const [offset, setOffset] = useState(0)
  const [width, setWidth] = useState(0)
  const [length, setLength] = useState(0)
  const overflow = width > 0 && length > width + 1
  const viewport = width - (overflow ? 80 : 0)
  const atStart = offset < 1
  const atEnd = offset + viewport >= length - 1
  const step = Math.max(130, viewport - 64)
  const move = (delta: number) =>
    strip.current?.scrollTo({ x: Math.max(0, offset + delta), animated: true })
  return (
    <View style={[row, { gap: 4 }]} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      {overflow && (
        <Tap
          label="Previous categories"
          on={() => move(-step)}
          disabled={atStart}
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
        {(['All', ...categories] as const).map((name) => (
          <FilterPill key={name} name={name} selected={category === name} on={() => select(name)} />
        ))}
        <View style={{ height: 20, width: 1, backgroundColor: line, marginHorizontal: 4 }} />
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
              backgroundColor: laundry ? lilac : tile,
            },
          ]}
        >
          <WashingMachine size={16} color={laundry ? accent : ink} />
          <T f="m" size={14} color={laundry ? accent : ink}>
            Laundry
          </T>
        </Tap>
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

const swatches: Record<string, string> = {
  ...basicColors,
  Gold: '#c89336',
  Charcoal: '#494549',
  Tan: '#ad7443',
  Orange: '#de662b',
  Mint: '#a2ccbe',
  Lavender: '#bba1dd',
}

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
                color={
                  swatches[
                    Object.keys(swatches).find((c) => c.toLowerCase() === name.toLowerCase()) ?? ''
                  ]
                }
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
  sample = false,
}: {
  items: Piece[]
  onItem: (p: Piece) => void
  onAll?: () => void
  onAdd: () => void
  sample?: boolean
}) {
  const strip = useRef<ScrollView>(null)
  const [category, select] = useState<CategoryName>('All')
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<WardrobeFilters>({})
  const [editing, edit] = useState(false)
  const { width: w } = useWindowDimensions()
  const small = w < 600
  const cols = w >= 1020 ? 6 : w >= 800 ? 5 : w >= 600 ? 4 : onAll ? 3 : 2
  const gap = small ? 12 : 18
  const visible = onAll ? items.slice(0, cols) : browseWardrobe(items, category, query, filters)
  const active = Object.entries(filters).filter(([, label]) => !!label)
  const filtered = !!(query.trim() || category !== 'All' || active.length)
  const hint =
    !sample &&
    !onAll &&
    !filtered &&
    items.length < 5 &&
    !items.some((p) => p.laundry) &&
    wardrobeHint(items)
  function reset() {
    strip.current?.scrollTo({ x: 0, animated: false })
    select('All')
    setQuery('')
    setFilters({})
  }
  return (
    <View style={{ marginTop: onAll ? (small ? 28 : 30) : 0, gap: small ? (onAll ? 16 : 12) : 17 }}>
      <View style={[spread, { flexWrap: 'wrap', gap: 12 }]}>
        <View style={[row, onAll ? { gap: 14 } : { gap: 12, maxWidth: '100%' }]}>
          <T
            size={onAll ? (small ? 23 : 28) : small ? (w < 360 ? 27 : 31) : 43}
            f="h"
            style={onAll ? undefined : { flexShrink: 1 }}
          >
            {sample ? 'Sample wardrobe' : onAll ? 'Recently added' : 'My wardrobe'}
          </T>
          {!onAll && (
            <T color={muted} size={14}>
              {visible.length !== items.length
                ? visible.length + ' of ' + items.length
                : items.length + (items.length === 1 ? ' item' : ' items')}
            </T>
          )}
        </View>
        {onAll ? (
          <Tap label="View wardrobe" on={onAll} style={[row, { gap: 8, paddingVertical: 6 }]}>
            <T f="m" size={small ? 13 : 15}>
              {small ? 'View all' : 'View wardrobe'}
            </T>
            <ArrowRight size={17} color={ink} strokeWidth={1.7} />
          </Tap>
        ) : (
          <View style={[row, { gap: 8, width: w < 920 ? '100%' : 390 }]}>
            <View
              style={[
                row,
                {
                  height: 44,
                  paddingLeft: 14,
                  paddingRight: 8,
                  gap: 8,
                  borderRadius: 14,
                  backgroundColor: tile,
                  flex: 1,
                },
              ]}
            >
              <Search color={muted} size={17} />
              <TextInput
                placeholder="Search wardrobe"
                accessibilityLabel="Search wardrobe"
                placeholderTextColor={muted}
                value={query}
                onChangeText={setQuery}
                returnKeyType="search"
                autoCorrect={false}
                style={{ color: ink, fontFamily: font.r, minWidth: 0, flex: 1, fontSize: 16 }}
              />
              {!!query && (
                <Round
                  icon={X}
                  size={28}
                  glyph={15}
                  on={() => setQuery('')}
                  label="Clear search"
                  plain
                  style={{ backgroundColor: tile }}
                />
              )}
            </View>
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
          </View>
        )}
      </View>
      {!onAll && (
        <CategoryStrip
          strip={strip}
          category={category}
          select={select}
          laundry={filters.availability === 'In laundry'}
          toggleLaundry={() =>
            setFilters({
              ...filters,
              availability: filters.availability === 'In laundry' ? undefined : 'In laundry',
            })
          }
        />
      )}
      {!!active.length && (
        <View style={[row, { gap: 7, flexWrap: 'wrap' }]}>
          {active.map(([key, label]) => (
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
          {active.length > 1 && (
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
      <View style={{ gap: gap + 7 }}>
        {Array.from({ length: Math.ceil(visible.length / cols) }, (_, i) => (
          <View key={i} style={{ flexDirection: 'row', gap }}>
            {Array.from({ length: cols }, (_, j) => {
              const item = visible[i * cols + j]
              return item ? (
                <Tap
                  key={item.id}
                  on={() => onItem(item)}
                  label={item.name}
                  style={{ flex: 1, gap: 8 }}
                  hover={{ transform: [{ translateY: -4 }] }}
                >
                  <View
                    style={[
                      center,
                      {
                        backgroundColor: tile,
                        aspectRatio: onAll ? 1 : 0.94,
                        width: '100%',
                        borderRadius: small ? 14 : 18,
                        padding: '11%',
                      },
                    ]}
                  >
                    <Photo item={item} />
                    {item.laundry && (
                      <View
                        style={[
                          center,
                          {
                            position: 'absolute',
                            top: 10,
                            right: 10,
                            borderRadius: 30,
                            width: 32,
                            height: 32,
                            backgroundColor: 'white',
                          },
                        ]}
                      >
                        <WashingMachine size={17} color={muted} />
                      </View>
                    )}
                  </View>
                  {!onAll && (
                    <View style={{ gap: 2, paddingHorizontal: 2 }}>
                      <T lines={1} size={15} f="m">
                        {item.name}
                      </T>
                      <T size={13} color={muted}>
                        {item.laundry
                          ? 'In laundry'
                          : item.template
                            ? 'Basic · ' + item.category
                            : item.category}
                      </T>
                    </View>
                  )}
                </Tap>
              ) : (
                <View key={j} style={{ flex: 1 }} />
              )
            })}
          </View>
        ))}
      </View>
      {!!hint && (
        <Tap
          label="Complete an outfit"
          on={onAdd}
          style={[row, { gap: 12, padding: 15, borderRadius: 15, backgroundColor: lilac }]}
        >
          <Shirt size={19} color={accent} />
          <T size={14} style={{ flex: 1, lineHeight: 20 }} f="m">
            {hint}
          </T>
          <ArrowRight size={18} color={accent} />
        </Tap>
      )}
      {!visible.length && (
        <View style={[center, { paddingVertical: small ? 6 : 32, gap: 8 }]}>
          <T f="h" size={26}>
            No matches
          </T>
          <T size={14} color={muted} style={{ textAlign: 'center' }}>
            {filters.availability === 'In laundry' && !items.some((p) => p.laundry)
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
}: {
  data: Data
  selected: string
  on: (s: string) => void
}) {
  const [month, change] = useState(() => new Date(selected + 'T12:00:00'))
  const year = month.getFullYear(),
    m = month.getMonth()
  const offset = (new Date(year, m, 1).getDay() + 6) % 7
  const length = new Date(year, m + 1, 0).getDate()
  return (
    <View style={{ gap: 14 }}>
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
            style={{ width: '14.28%', textAlign: 'center', marginBottom: 10 }}
          >
            {s}
          </T>
        ))}
        {Array.from({ length: length + offset }, (_, i) => {
          const d = i + 1 - offset,
            date = localDate(new Date(year, m, d))
          return d < 1 ? (
            <View key={date} style={{ width: '14.28%' }} />
          ) : (
            <Tap
              key={date}
              on={() => on(date)}
              label={date}
              style={[center, { width: '14.28%', height: 44 }]}
            >
              <View
                style={[
                  center,
                  {
                    borderRadius: 40,
                    height: 38,
                    width: 38,
                    backgroundColor: date === selected ? ink : date === localDate() ? lilac : 'white',
                  },
                ]}
              >
                <T size={15} f="m" color={date === selected ? 'white' : ink}>
                  {d}
                </T>
                {data.plan[date] && (
                  <View
                    style={{
                      position: 'absolute',
                      bottom: 3,
                      height: 5,
                      width: 5,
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

export function Planner({
  data,
  open,
  remove,
  generate,
}: {
  data: Data
  open: (l: Look) => void
  remove: (d: string) => void
  generate: (d: string) => void
}) {
  const [day, setDay] = useState(localDate())
  const look = data.plan[day]
  const { width: w } = useWindowDimensions()
  return (
    <View style={{ gap: 24 }}>
      <T size={w < 600 ? 31 : 43} f="h">
        Outfit planner
      </T>
      <View
        style={{
          flexDirection: w < 880 ? 'column' : 'row',
          alignItems: w < 880 ? 'stretch' : 'flex-start',
          gap: w < 600 ? 20 : 42,
        }}
      >
        <View
          style={{
            borderRadius: 24,
            borderColor: line,
            borderWidth: 1,
            padding: w < 600 ? 16 : 24,
            width: w < 880 ? '100%' : '43%',
          }}
        >
          <Calendar data={data} selected={day} on={setDay} />
        </View>
        <View style={{ flexGrow: 1, flexBasis: w < 880 ? 'auto' : 0, gap: 16 }}>
          <T size={25} f="h">
            {new Date(day + 'T12:00:00').toLocaleDateString('en-US', {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
          </T>
          {look ? (
            <>
              <Tap on={() => open(look)} label={look.title}>
                <Collage
                  items={partOf(data.items, look)}
                  style={{ width: '100%', aspectRatio: 1.65, borderRadius: 20 }}
                />
              </Tap>
              <View style={spread}>
                <T f="h" size={22}>
                  {look.title}
                </T>
                <Round icon={CalendarMinus} on={() => remove(day)} label="Remove from planner" />
              </View>
              {partOf(data.items, look).some((p) => p.laundry) && (
                <T color={accent}>One or more pieces are in the laundry.</T>
              )}
            </>
          ) : (
            <Empty
              icon={CalendarPlus}
              title="No outfit planned"
              body="Choose an outfit for this day and add it with the calendar button."
              label="Pick an outfit"
              on={() => generate(day)}
            />
          )}
        </View>
      </View>
    </View>
  )
}
