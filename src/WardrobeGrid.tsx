import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AccessibilityInfo, Platform, TextInput, View, useWindowDimensions } from 'react-native'
import {
  Archive,
  Box,
  CalendarDays,
  Check,
  ChevronDown,
  Plus,
  Search,
  WashingMachine,
  X,
} from 'lucide-react-native'
import { dayLabel, offset } from './planDates'
import { localDate, type Piece } from './stylist'
import { searchWardrobe, type WearLog } from './wardrobeFilters'
import {
  Action,
  Photo,
  Round,
  Sheet,
  SheetFooter,
  T,
  Tap,
  accent,
  center,
  font,
  ink,
  lilac,
  muted,
  row,
  spread,
  tile,
} from './ui'

export function WardrobeSearch({
  query,
  change,
  label = 'Search wardrobe',
}: {
  query: string
  change: (value: string) => void
  label?: string
}) {
  const [focus, setFocus] = useState(false)
  const field = useRef<TextInput>(null)
  return (
    <View
      style={[
        row,
        {
          height: 44,
          paddingLeft: 13,
          paddingRight: 4,
          gap: 8,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: focus ? accent : tile,
          backgroundColor: tile,
          flexGrow: 1,
          flexBasis: 0,
        },
      ]}
    >
      <Search color={focus ? accent : muted} size={17} />
      <TextInput
        ref={field}
        {...(Platform.OS === 'web' && { dataSet: { focusBorder: 'true' } })}
        placeholder={label}
        accessibilityLabel={label}
        placeholderTextColor={muted}
        value={query}
        onChangeText={change}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
        style={{
          color: ink,
          fontFamily: font.r,
          minWidth: 0,
          flex: 1,
          fontSize: 16,
          height: 40,
          ...(Platform.OS === 'web' && { outlineWidth: 0 }),
        }}
      />
      {!!query && (
        <Round
          icon={X}
          size={34}
          glyph={15}
          on={() => {
            change('')
            if (Platform.OS === 'web' && document.activeElement?.matches(':focus-visible'))
              field.current?.focus()
          }}
          label="Clear search"
          plain
          style={{ backgroundColor: tile }}
        />
      )}
    </View>
  )
}

type GridProps = {
  items: Piece[]
  onItem: (p: Piece) => void
  columns: number
  preview?: boolean
  selection?: Set<string>
  onAdd?: () => void
  pageKey?: string
}

export function WardrobeGrid({ items, onItem, columns, preview, selection, onAdd, pageKey }: GridProps) {
  const { width } = useWindowDimensions()
  const small = width < 600
  const compact = !!selection || (small && columns >= 3)
  const gap = compact ? 10 : small ? 13 : 18
  // The parent already scrolls. A new filter starts on page one even in
  // its first render, before the old expansion state has been cleared.
  const [expanded, setExpanded] = useState<{ key?: string; pages: number }>()
  useEffect(() => setExpanded(undefined), [pageKey])
  const pages = expanded && expanded.key === pageKey ? expanded.pages : 1
  const pageSize = Math.ceil(24 / columns) * columns
  const shown = Math.min(items.length, pageSize * pages)
  const more = items.length - shown
  const description = useId()
  const status =
    Platform.OS === 'web' && !selection && items.some((item) => item.laundry || item.stored)
      ? description
      : undefined
  const first = useRef<View>(null)
  const follow = useRef(false)
  const press = useRef(onItem)
  useLayoutEffect(() => {
    // Tiles keep a stable handler even when the current selection changes.
    press.current = onItem
    if (!follow.current) return
    follow.current = false
    if (!first.current) return
    if (Platform.OS === 'web') first.current.focus()
    else AccessibilityInfo.sendAccessibilityEvent(first.current, 'focus')
  })
  return (
    <View style={{ gap: gap + 5 }}>
      {status && (
        <>
          <span hidden id={status}>
            In laundry
          </span>
          <span hidden id={status + 'away'}>
            Put away
          </span>
        </>
      )}
      {Array.from({ length: Math.ceil(shown / pageSize) }, (_, i) => (
        <WardrobePage
          key={i}
          start={i * pageSize}
          count={Math.min(pageSize, shown - i * pageSize)}
          first={pages > 1 && i === pages - 1 ? first : undefined}
          items={items}
          columns={columns}
          small={small}
          compact={compact}
          gap={gap}
          status={status}
          preview={preview}
          selection={selection}
          press={press}
          onAdd={onAdd}
        />
      ))}
      {more > 0 && (
        <View style={[center, { gap: 6 }]}>
          <T color={muted} size={13}>
            {shown} of {items.length} items
          </T>
          <Action
            label={'Show ' + Math.min(more, pageSize) + ' more'}
            on={() => {
              // The button moves past the new items. Leave pointer scrolling
              // alone, but keep keyboard navigation on the first new tile.
              follow.current =
                Platform.OS !== 'web' || !!document.activeElement?.matches(':focus-visible')
              setExpanded({ key: pageKey, pages: pages + 1 })
            }}
            secondary
            icon={ChevronDown}
            style={{ height: 43 }}
          />
        </View>
      )}
    </View>
  )
}

// Reuse each finished page as the grid grows. Only the last page gets
// the ref used for keyboard focus.
const WardrobePage = React.memo(function WardrobePage({
  start,
  count,
  first,
  items,
  columns,
  small,
  compact,
  gap,
  status,
  preview,
  selection,
  press,
  onAdd,
}: Omit<GridProps, 'onItem' | 'pageKey'> & {
  start: number
  count: number
  first?: React.Ref<View>
  small: boolean
  compact: boolean
  gap: number
  status?: string
  press: React.RefObject<GridProps['onItem']>
}) {
  return Array.from({ length: Math.ceil(count / columns) }, (_, i) => (
    <View key={i} style={{ flexDirection: 'row', gap }}>
      {Array.from({ length: columns }, (_, j) => {
        const index = start + i * columns + j
        const item = items[index]
        if (onAdd && index === items.length)
          return (
            <Tap key="add" label="Add another piece" on={onAdd} style={{ flex: 1 }}>
              <View
                style={[
                  center,
                  {
                    width: '100%',
                    aspectRatio: compact ? 1 : 0.96,
                    gap: 8,
                    borderRadius: small ? 14 : 18,
                    borderColor: '#c9badf',
                    borderWidth: 1.5,
                    borderStyle: 'dashed',
                  },
                ]}
              >
                <View
                  style={[center, { borderRadius: 22, height: 39, width: 39, backgroundColor: lilac }]}
                >
                  <Plus size={19} color={accent} />
                </View>
                <T size={14} f="m" color={accent}>
                  Add more
                </T>
              </View>
            </Tap>
          )
        if (!item) return <View key={'gap' + j} style={{ flex: 1 }} />
        return (
          <WardrobeTile
            key={item.id}
            item={item}
            first={index === start ? first : undefined}
            onItem={press}
            active={selection?.has(item.id)}
            compact={compact}
            small={small}
            preview={preview}
            availability={item.laundry ? status : item.stored && status ? status + 'away' : undefined}
          />
        )
      })}
    </View>
  ))
})

// A page expansion or single selection should leave the other photos and
// their SVG filters alone. Pass each tile its own selection state.
const WardrobeTile = React.memo(function WardrobeTile({
  item,
  first,
  onItem,
  active,
  compact,
  small,
  preview,
  availability,
}: {
  item: Piece
  first?: React.Ref<View>
  onItem: React.RefObject<GridProps['onItem']>
  active?: boolean
  compact: boolean
  small: boolean
  preview?: boolean
  availability?: string
}) {
  const selection = active !== undefined
  return (
    <Tap
      ref={first}
      on={() => onItem.current(item)}
      hint={selection ? undefined : item.laundry ? 'In laundry' : item.stored ? 'Put away' : undefined}
      describedBy={availability}
      label={selection ? (active ? 'Deselect ' : 'Select ') + item.name : item.name}
      selected={active}
      style={{ flex: 1, gap: 7 }}
      hover={{ transform: [{ translateY: -3 }] }}
    >
      <View
        style={[
          center,
          {
            backgroundColor: active ? lilac : tile,
            borderColor: active ? accent : 'transparent',
            borderWidth: 1.5,
            aspectRatio: preview || compact ? 1 : 0.96,
            width: '100%',
            borderRadius: small || selection ? 14 : 18,
            padding: selection ? '14%' : '11%',
          },
        ]}
      >
        <Photo thumbnail item={item} shadow={!preview} />
        {!selection && !!item.modelId && Platform.OS === 'web' && (
          <View
            style={[
              row,
              {
                position: 'absolute',
                left: 5,
                top: 6,
                gap: 3,
                borderRadius: 15,
                paddingHorizontal: 7,
                paddingVertical: 5,
                backgroundColor: 'white',
              },
            ]}
          >
            <Box size={14} color={accent} />
            {!compact && (
              <T f="s" size={12} color={accent}>
                3D
              </T>
            )}
          </View>
        )}
        {!!selection && (
          <View
            style={[
              center,
              {
                position: 'absolute',
                top: 6,
                right: 6,
                width: 23,
                height: 23,
                borderRadius: 14,
                backgroundColor: active ? accent : 'white',
                borderColor: active ? accent : '#c9c4ce',
                borderWidth: 1,
              },
            ]}
          >
            {active && <Check size={15} strokeWidth={2.5} color="white" />}
          </View>
        )}
        {!selection && (item.laundry || item.stored) && (
          <View
            style={[
              center,
              {
                position: 'absolute',
                top: 7,
                right: 7,
                borderRadius: 20,
                width: compact ? 26 : 31,
                height: compact ? 26 : 31,
                backgroundColor: 'white',
              },
            ]}
          >
            {item.laundry ? (
              <WashingMachine size={compact ? 14 : 17} color={accent} />
            ) : (
              <Archive size={compact ? 14 : 17} color={muted} />
            )}
          </View>
        )}
      </View>
      {!preview && (
        <View style={{ gap: 2, paddingHorizontal: 2 }}>
          <T lines={compact ? 2 : 1} size={compact ? 13 : 15} f="m" color={active ? accent : ink}>
            {item.name}
          </T>
          {!compact && (
            <T size={13} color={item.laundry ? accent : muted}>
              {item.laundry
                ? 'In laundry'
                : item.stored
                  ? 'Put away'
                  : item.template
                    ? 'Basic · ' + item.category
                    : item.category}
            </T>
          )}
        </View>
      )}
    </Tap>
  )
})

type LaundryProps = {
  items: Piece[]
  filtered: Piece[]
  restore: boolean
  // Only these pieces of an outfit that was worn, with the usual ones ticked.
  outfit?: boolean
  // The day each piece is planned for next.
  needed?: ReadonlyMap<string, string>
  wears?: WearLog
  onApply: (ids: string[], laundry: boolean) => void
  close: () => void
}

const washedOften = (p: Piece) => p.category === 'Tops' || p.category === 'Dresses'

export function LaundrySheet({
  items,
  filtered,
  restore,
  outfit,
  needed,
  wears,
  onApply,
  close,
}: LaundryProps) {
  const { width } = useWindowDimensions()
  const [all, setAll] = useState(false)
  const scope = all ? items : filtered
  const [cleaning, setCleaning] = useState(() => restore || scope.every((p) => p.laundry))
  const [query, setQuery] = useState('')
  const [selection, setSelection] = useState(
    () => new Set(outfit ? filtered.filter((p) => !p.laundry && washedOften(p)).map((p) => p.id) : []),
  )
  // Clothes that are planned soon come first when it is time to do the washing.
  // Otherwise the ones worn this week do, since those are likely to need it.
  const { pool, due, worn } = useMemo(() => {
    const today = localDate()
    const since = offset(today, -6)
    const pool = scope.filter((p) => !!p.laundry === cleaning)
    const day = (p: Piece) => needed?.get(p.id) ?? ''
    const due = cleaning ? pool.filter(day).sort((a, b) => day(a).localeCompare(day(b))) : []
    if (cleaning)
      return { pool: due.length ? [...due, ...pool.filter((p) => !day(p))] : pool, due, worn: 0 }
    const last = (p: Piece) => wears?.get(p.id)?.latest ?? ''
    const recent = pool.filter((p) => last(p) >= since && last(p) <= today)
    recent.sort((a, b) => last(b).localeCompare(last(a)))
    const first = new Set(recent)
    return { pool: [...recent, ...pool.filter((p) => !first.has(p))], due, worn: recent.length }
  }, [scope, cleaning, needed, wears])
  const { visible, closeMatches } = useMemo(() => searchWardrobe(pool, 'All', query, {}), [pool, query])
  const dirtyCount = cleaning ? pool.length : scope.length - pool.length
  const selected = pool.filter((p) => selection.has(p.id))
  const count = selected.length
  const matched = visible.filter((p) => selection.has(p.id)).length
  const selectedAll = matched === visible.length
  function select(items: Piece[], include: boolean) {
    const next = new Set(selection)
    for (const p of items) {
      if (include) next.add(p.id)
      else next.delete(p.id)
    }
    setSelection(next)
  }
  return (
    <Sheet title="Laundry" close={close} width={565}>
      <View style={{ gap: 12 }}>
        <View style={[row, { backgroundColor: tile, borderRadius: 25, padding: 4 }]}>
          {[false, true].map((dirty) => {
            const active = dirty === cleaning
            const label = dirty ? 'In laundry' : 'Ready to wear'
            return (
              <Tap
                key={label}
                label={label}
                on={() => {
                  if (!active) {
                    setCleaning(dirty)
                    setQuery('')
                    setSelection(new Set())
                  }
                }}
                selected={active}
                style={[
                  center,
                  { flex: 1, minHeight: 40, borderRadius: 22, backgroundColor: active ? ink : tile },
                ]}
              >
                <T f="s" size={width < 380 ? 13 : 14} color={active ? 'white' : muted}>
                  {label} · {dirty ? dirtyCount : scope.length - dirtyCount}
                </T>
              </Tap>
            )
          })}
        </View>
        {!all && filtered.length !== items.length && (
          <View style={[spread, { gap: 8 }]}>
            <T size={14} color={muted} style={{ flexShrink: 1 }}>
              {outfit ? 'From the outfit you wore' : 'Using wardrobe filters'}
            </T>
            <Tap label="Show all clothes" on={() => setAll(true)} style={[center, { minHeight: 36 }]}>
              <T f="s" size={14} color={accent}>
                Show all clothes
              </T>
            </Tap>
          </View>
        )}
        {pool.length > 0 && (
          <T size={14} color={muted} style={{ lineHeight: 20 }}>
            {cleaning
              ? 'Select clean pieces to use in outfits again.'
              : 'Select pieces to leave out of outfits until you mark them clean.' +
                (worn > 0 && worn < pool.length ? ' Recently worn ones come first.' : '')}
          </T>
        )}
        {due.length > 0 && (
          <View
            style={[
              row,
              { gap: 10, padding: 12, borderRadius: 14, backgroundColor: lilac, minHeight: 44 },
            ]}
          >
            <CalendarDays size={17} color={accent} />
            <T f="m" size={14} style={{ flex: 1, lineHeight: 20 }}>
              {due.length === 1
                ? `${due[0].name} is planned for ${dayLabel(needed!.get(due[0].id)!)}.`
                : `${due.length} pieces are planned, the first for ${dayLabel(needed!.get(due[0].id)!)}.`}
            </T>
            {due.some((p) => !selection.has(p.id)) && (
              <Tap
                label={due.length === 1 ? 'Select planned piece' : 'Select planned pieces'}
                on={() => select(due, true)}
                style={[center, { minHeight: 36, minWidth: 48, marginVertical: -8 }]}
              >
                <T f="s" size={14} color={accent}>
                  Select
                </T>
              </Tap>
            )}
          </View>
        )}
        {pool.length > 9 && (
          <View style={row}>
            <WardrobeSearch label="Find a piece" query={query} change={setQuery} />
          </View>
        )}
      </View>
      {visible.length ? (
        <View style={{ gap: 8 }}>
          <View style={[spread, { gap: 8, flexWrap: 'wrap' }]}>
            <View accessibilityLiveRegion="polite">
              <T size={14} color={muted}>
                {closeMatches ? 'Close matches' : count + ' selected'}
              </T>
            </View>
            <Tap
              label={
                (selectedAll ? 'Deselect ' : 'Select ') +
                (visible.length === 1 ? 'item' : `all ${visible.length} matching items`)
              }
              on={() => select(visible, !selectedAll)}
              style={[center, { minHeight: 38 }]}
            >
              <T f="s" color={accent} size={14}>
                {selectedAll ? 'Deselect' : 'Select'}
                {visible.length === 1 ? ' item' : ' all ' + visible.length}
              </T>
            </Tap>
          </View>
          <WardrobeGrid
            items={visible}
            pageKey={query + cleaning}
            columns={width < 370 ? 2 : width < 530 ? 3 : 4}
            selection={selection}
            onItem={(p) => select([p], !selection.has(p.id))}
          />
        </View>
      ) : (
        <View style={[center, { gap: 12, paddingVertical: 22 }]}>
          <WashingMachine size={28} color={accent} />
          <T f="s" style={{ textAlign: 'center' }}>
            {query ? 'No matches' : cleaning ? 'Nothing in the laundry' : 'Everything is in the laundry'}
          </T>
          {!query && (
            <T size={14} color={muted} style={{ textAlign: 'center' }}>
              {cleaning
                ? 'Choose Ready to wear to add clothes.'
                : 'Choose In laundry to mark pieces clean.'}
            </T>
          )}
        </View>
      )}
      {!!pool.length && (
        <SheetFooter>
          <View style={{ gap: 8 }}>
            {count > matched && (
              <Tap
                label="Clear search and keep selected items"
                on={() => setQuery('')}
                style={[center, { minHeight: 34 }]}
              >
                <T size={14} color={accent} f="m">
                  {count - matched} outside search · Clear search
                </T>
              </Tap>
            )}
            <View style={[row, { gap: 12 }]}>
              {count > 0 && (
                <Tap
                  label="Clear selection"
                  on={() => setSelection(new Set())}
                  style={[center, { minHeight: 44, paddingHorizontal: 5 }]}
                >
                  <T color={accent} f="s">
                    Clear
                  </T>
                </Tap>
              )}
              <Action
                label={
                  cleaning
                    ? count
                      ? 'Mark ' + count + ' clean'
                      : 'Mark clean'
                    : count
                      ? 'Send ' + count + ' to laundry'
                      : 'Send to laundry'
                }
                disabled={!count}
                on={() =>
                  onApply(
                    selected.map((p) => p.id),
                    !cleaning,
                  )
                }
                icon={cleaning ? Check : WashingMachine}
                style={{ flex: 1, paddingHorizontal: 8 }}
              />
            </View>
          </View>
        </SheetFooter>
      )}
    </Sheet>
  )
}
