import React, { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Platform, View, useWindowDimensions } from 'react-native'
import { Check, ChevronDown, Heart, WashingMachine } from 'lucide-react-native'
import { Collage } from './Outfit'
import { WardrobeSearch } from './WardrobeGrid'
import {
  collections,
  distinguishingPieces,
  inCollection,
  savedCatalog,
  searchSaved,
  type Collection,
  type SavedOutfit,
} from './savedLooks'
import { isPersonal, localDate, type Data, type Look } from './stylist'
import { lastWorn } from './wear'
import { Action, Sheet, T, Tap, accent, center, ink, lilac, muted, paper, row, tile } from './ui'

type Props = {
  data: Data
  view: (look: Look) => void
  unsave: (look: Look) => void
  empty: React.ReactNode
}

const step = 12
const labels = {
  'All outfits': 'All',
  'Good for today': 'Today',
  'Ready to wear': 'Ready',
  'In laundry': 'Laundry',
  'Sample looks': 'Samples',
}

function status(outfit: SavedOutfit, compact: boolean) {
  if (outfit.missing) return 'Missing piece'
  const notes = []
  if (outfit.sample) notes.push(outfit.pieces.some(isPersonal) ? 'Includes sample' : 'Sample look')
  if (outfit.washing.length) {
    const what = outfit.washing.length === 1 ? outfit.washing[0].name : outfit.washing.length + ' pieces'
    notes.push(compact ? 'In laundry' : 'In laundry: ' + what)
  }
  return notes.join(' · ')
}

export function SavedOutfits({ data, view, unsave, empty }: Props) {
  const { width, height } = useWindowDimensions()
  const [query, search] = useState('')
  const [collection, choose] = useState<Collection>('All outfits')
  const [menu, open] = useState(false)
  const [limit, show] = useState(step)
  const { saved, items, weather } = data
  const catalog = useMemo(() => savedCatalog({ saved, items, weather }), [saved, items, weather])
  // Keep the remaining looks in place when a heart is removed, including
  // when the collection drops just below the search threshold.
  const [tints] = useState(() => new Map(catalog.outfits.map((o) => [o.key, o.tint])))
  const matches = useMemo(() => searchSaved(catalog, query), [catalog, query])
  const results = useMemo(
    () => matches.filter((outfit) => inCollection(outfit, collection)),
    [matches, collection],
  )
  const details = useMemo(() => distinguishingPieces(results), [results])
  const visible = results.slice(0, limit)
  const today = localDate()
  const more = results.length - visible.length
  // A filter that would show every outfit or none has nothing to offer.
  const scopes = collections.filter((scope) => {
    const count = catalog.outfits.filter((outfit) => inCollection(outfit, scope)).length
    return scope === 'All outfits' || scope === collection || (count > 0 && count < saved.length)
  })
  const filter = scopes.length > 1
  const browse =
    (saved.length > 1 && Math.max(saved.length, tints.size) >= 6) ||
    !!query ||
    collection !== 'All outfits'
  const layout = cardLayout(width, height, saved.length)
  const { gap, compact } = layout

  // Keep the keyboard on a look, never on a second destructive heart, when
  // a result is removed. Newly revealed pages start at their first result.
  const cards = useRef<(View | null)[]>([])
  const fallback = useRef<View>(null)
  const focus = useRef<number | null>(null)
  function afterRender(index: number) {
    if (Platform.OS === 'web' && document.activeElement?.matches(':focus-visible')) focus.current = index
  }
  useLayoutEffect(() => {
    if (focus.current === null) return
    const next = cards.current[Math.min(focus.current, visible.length - 1)] ?? fallback.current
    focus.current = null
    next?.focus()
  })

  function select(scope: Collection) {
    choose(scope)
    show(step)
    open(false)
  }

  if (!saved.length)
    return (
      <View ref={fallback} tabIndex={Platform.OS === 'web' ? -1 : undefined}>
        {empty}
      </View>
    )
  return (
    <View style={{ gap: compact ? 14 : 20 }}>
      {browse && (
        <View style={[row, { gap: 8, maxWidth: 570 }]}>
          <WardrobeSearch
            label="Search outfits"
            query={query}
            change={(value) => {
              search(value)
              show(step)
            }}
          />
          {filter ? (
            <Tap
              label={'Filter saved outfits, ' + collection + ', ' + results.length}
              on={() => open(true)}
              style={[
                row,
                {
                  minHeight: 44,
                  paddingHorizontal: 11,
                  gap: 6,
                  borderRadius: 14,
                  backgroundColor: collection === 'All outfits' ? tile : lilac,
                },
              ]}
            >
              <View accessibilityLiveRegion="polite">
                <T f="s" size={14} color={collection === 'All outfits' ? ink : accent}>
                  {labels[collection]} · {results.length}
                </T>
              </View>
              <ChevronDown size={16} color={ink} />
            </Tap>
          ) : (
            <View accessibilityLiveRegion="polite">
              <T size={14} color={muted}>
                {results.length} {results.length === 1 ? 'outfit' : 'outfits'}
              </T>
            </View>
          )}
        </View>
      )}
      {!visible.length ? (
        <View
          ref={fallback}
          tabIndex={Platform.OS === 'web' ? -1 : undefined}
          style={[center, { paddingVertical: 28, gap: 10 }]}
          accessibilityLiveRegion="polite"
        >
          <T f="h" size={24}>
            No matching outfits
          </T>
          <T color={muted} style={{ textAlign: 'center' }}>
            Try an item, color or occasion.
          </T>
          <Action
            label="Show all outfits"
            secondary
            on={() => {
              search('')
              select('All outfits')
              afterRender(0)
            }}
          />
        </View>
      ) : (
        <View
          style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -gap / 2, rowGap: gap }}
        >
          {visible.map((outfit, index) => (
            <SavedCard
              key={outfit.key}
              outfit={outfit}
              detail={details.get(outfit.key)}
              worn={lastWorn(data, outfit.look, today)}
              tint={tints.get(outfit.key) ?? outfit.tint}
              layout={layout}
              view={view}
              buttonRef={(node) => {
                cards.current[index] = node
              }}
              remove={() => {
                afterRender(index)
                unsave(outfit.look)
              }}
            />
          ))}
        </View>
      )}
      {more > 0 && (
        <Action
          label={'Show ' + Math.min(step, more) + ' more ' + (more === 1 ? 'outfit' : 'outfits')}
          secondary
          icon={ChevronDown}
          on={() => {
            afterRender(visible.length)
            show(limit + step)
          }}
        />
      )}
      {menu && (
        <Sheet title="Show outfits" close={() => open(false)}>
          {scopes.map((scope) => {
            const count = matches.filter((outfit) => inCollection(outfit, scope)).length
            const selected = scope === collection
            return (
              <Tap
                key={scope}
                label={scope}
                selected={selected}
                disabled={!count && scope !== 'All outfits'}
                on={() => select(scope)}
                style={[
                  row,
                  {
                    minHeight: 50,
                    gap: 8,
                    borderRadius: 13,
                    paddingHorizontal: 14,
                    backgroundColor: selected ? lilac : tile,
                  },
                ]}
              >
                <T f="m" style={{ flex: 1 }}>
                  {scope}
                </T>
                <T color={muted} size={14}>
                  {count}
                </T>
                {selected && <Check size={18} color={accent} />}
              </Tap>
            )
          })}
        </Sheet>
      )}
    </View>
  )
}

function cardLayout(width: number, height: number, count: number) {
  // Outfits are told apart by their picture, so give it the room. Only the
  // smallest and the flattest screens use a list.
  const phone = width < 620
  const columns = phone ? (count > 1 && width >= 350 ? 2 : 1) : width < 960 ? 2 : 3
  const compact = count > 1 && width >= 240 && (width < 350 || (!phone && height < 510 && width < 960))
  const pair = phone && columns === 2
  const gap = compact || pair ? 12 : 22
  const thumb = width < 360 || (width >= 620 && width < 740) ? 102 : width < 440 ? 128 : 146
  const titleSize = compact ? (width < 360 ? 17 : 19) : pair ? 17 : 22
  return { compact, pair, titleSize, gap, columns, thumb }
}

function SavedCard({
  outfit,
  detail,
  worn,
  tint,
  layout,
  view,
  remove,
  buttonRef,
}: {
  outfit: SavedOutfit
  detail?: string
  worn?: string
  tint: number
  layout: ReturnType<typeof cardLayout>
  view: Props['view']
  remove: () => void
  buttonRef: (node: View | null) => void
}) {
  const { titleSize, columns, thumb, gap, compact, pair } = layout
  const { look, pieces } = outfit
  const note = status(outfit, compact)
  const description = [look.occasion, worn, note, ...pieces.map((p) => p.name)]
    .filter(Boolean)
    .join(', ')
  return (
    <View
      role={Platform.OS === 'web' ? 'group' : undefined}
      accessibilityLabel={Platform.OS === 'web' ? look.title + ', ' + description : undefined}
      style={[
        {
          paddingHorizontal: gap / 2,
          width: columns === 1 ? '100%' : columns === 2 ? '50%' : '33.333%',
        },
        compact && row,
      ]}
    >
      <Tap
        ref={buttonRef}
        label={look.title}
        hint={description}
        on={() => view(look)}
        style={[{ gap: compact ? 11 : 9, borderRadius: 14 }, compact && [row, { flex: 1 }]]}
        hover={compact ? { backgroundColor: tile } : { transform: [{ translateY: -2 }] }}
      >
        <Collage
          items={pieces}
          tint={tint}
          portrait={pair}
          style={
            compact
              ? { width: thumb, aspectRatio: 1.16, borderRadius: 14 }
              : { aspectRatio: pair ? 0.86 : 1.35, width: '100%', borderRadius: pair ? 16 : 20 }
          }
        />
        <View style={[{ gap: 4 }, compact && { flex: 1 }]}>
          <View style={{ gap: 4 }}>
            <T f="h" size={titleSize} lines={2}>
              {look.title}
            </T>
            <T color={muted} size={pair ? 13 : 14} lines={2}>
              {look.occasion}
              {detail ? ' · ' + detail : ''}
              {/* Keep the date in one piece when the line wraps. */}
              {worn ? ' · ' + worn.replaceAll(' ', '\u00a0') : ''}
            </T>
          </View>
          {!!note && (
            <View style={[row, { gap: 5 }]}>
              {!!outfit.washing.length && <WashingMachine size={14} color={accent} />}
              <T color={accent} size={13} f="m" style={{ flex: 1, lineHeight: 18 }} lines={2}>
                {note}
              </T>
            </View>
          )}
        </View>
      </Tap>
      <Tap
        label="Unsave outfit"
        hint={look.title + ', ' + description}
        selected
        on={remove}
        style={[
          center,
          { width: 44, height: 44, borderRadius: 22 },
          !compact && { position: 'absolute', top: pair ? 2 : 8, right: gap / 2 + (pair ? 2 : 8) },
        ]}
      >
        <View
          style={[
            center,
            {
              width: 35,
              height: 35,
              borderRadius: 18,
              backgroundColor: compact ? lilac : paper,
            },
          ]}
        >
          <Heart size={18} color={accent} fill={accent} />
        </View>
      </Tap>
    </View>
  )
}
