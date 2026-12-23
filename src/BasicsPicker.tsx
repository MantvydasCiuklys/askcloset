import React, { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AccessibilityInfo, Platform, View, useWindowDimensions } from 'react-native'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Plus,
  Sparkles,
} from 'lucide-react-native'
import * as Crypto from 'expo-crypto'
import { wardrobeGap, type Category, type Piece } from './stylist'
import {
  Action,
  Photo,
  SheetFooter,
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
  useSheetDismiss,
  useSheetPage,
  useUnsavedSheet,
} from './ui'
import { basicColors } from './basicColors'
import {
  suggestedBasics,
  basicKey,
  basicName,
  basicPiece,
  collectBasics,
  ownedBasicKeys,
  type Basic,
  type BasicChoice,
} from './basics.ts'

type Props = {
  candidate?: Piece
  initialCategory?: Category
  initialChoices?: BasicChoice[]
  owned: Piece[]
  onBatch: (items: Piece[]) => void
  // Only when another sheet opened this one.
  back?: () => void
}
type Filter = Category | 'All'
const filters: Filter[] = [
  'All',
  'Tops',
  'Bottoms',
  'Shoes',
  'Dresses',
  'Outerwear',
  'Bags',
  'Accessories',
]

function focus(node?: View | null) {
  if (!node) return
  if (Platform.OS === 'web') node.focus()
  else AccessibilityInfo.sendAccessibilityEvent(node, 'focus')
}

function Dot({ color, size = 13 }: { color: string; size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: basicColors[color] ?? '#cc9f48',
        borderWidth: 1,
        borderColor: '#281f3122',
      }}
    />
  )
}

// Tinted previews use SVG filters. Selecting one shade doesn't change any
// of the others, even when the palette is re-rendered with a new count.
const Preview = React.memo(function Preview({ template, color }: BasicChoice) {
  const piece = basicPiece(template, color, 'preview-' + template)
  return <Photo item={piece} shadow />
})

type Selection = {
  basic: Basic
  colors: string[]
  owned: Set<string>
  toggle: (color: string) => void
}

type Trigger = 'image' | 'shades'

function Tile({
  basic,
  colors,
  owned,
  imageRef,
  shadesRef,
  editing,
  toggle,
  palette,
  compact,
  short,
}: Selection & {
  imageRef?: React.Ref<View>
  shadesRef?: React.Ref<View>
  editing: boolean
  palette: (trigger: Trigger) => void
  compact: boolean
  short: boolean
}) {
  const count = colors.length
  const color = colors[count - 1] ?? basic.color
  const already = owned.has(basicKey(basic.template, color))
  const adjustable = basic.colors.length > 1
  const active = count > 0
  const many = count > 1
  const Chevron = editing ? ChevronUp : ChevronDown
  const name = basicName(basic, color)
  const full = already && basic.colors.every((c) => owned.has(basicKey(basic.template, c)))
  const caption = (
    <>
      <T f="s" size={compact ? 13 : 14}>
        {basic.label}
      </T>
      <View style={[row, center, { gap: 3 }]}>
        <View style={row}>
          {(many ? colors.slice(compact ? -2 : -3) : [color]).map((tone, i) => (
            <View key={tone} style={{ marginLeft: i ? -5 : 0 }}>
              <Dot color={tone} size={compact ? 11 : 13} />
            </View>
          ))}
        </View>
        <T size={compact ? 12 : 13} f="m" color={already || active || editing ? accent : muted}>
          {already ? 'Owned' : many ? count + ' colors' : color}
        </T>
        {adjustable && <Chevron size={13} color={editing ? accent : muted} />}
      </View>
    </>
  )
  // Single-color items have one target. Keep the owned label at full
  // contrast even when its picture is disabled.
  const singleCaption = !adjustable && <View style={[center, { minHeight: 46, gap: 3 }]}>{caption}</View>
  return (
    <View style={{ flex: 1, gap: 3 }}>
      <Tap
        ref={imageRef}
        label={many ? 'Manage ' + basic.label : name}
        hint={full ? 'Already in your wardrobe' : many || already ? 'Choose colors' : undefined}
        selected={active}
        disabled={full}
        on={already || many ? () => palette('image') : () => toggle(color)}
        style={{ borderRadius: 15, gap: 3 }}
        hover={{ opacity: 0.8 }}
      >
        <View
          style={[
            center,
            {
              aspectRatio: short ? 1.6 : 1.04,
              width: '100%',
              padding: short ? 5 : compact ? 9 : 13,
              borderRadius: 15,
              borderWidth: 1.5,
              borderColor: active || editing ? accent : 'transparent',
              backgroundColor: active ? lilac : tile,
            },
          ]}
        >
          <Preview template={basic.template} color={color} />
          <View
            style={[
              center,
              {
                position: 'absolute',
                top: 5,
                right: 5,
                minWidth: 22,
                height: 22,
                borderRadius: 11,
                backgroundColor: active ? accent : paper,
              },
            ]}
          >
            {many ? (
              <T color={paper} f="s" size={13}>
                {count}
              </T>
            ) : active || already ? (
              <Check size={14} color={active ? paper : accent} strokeWidth={2.5} />
            ) : (
              <Plus size={14} color={ink} />
            )}
          </View>
        </View>
        {!full && singleCaption}
      </Tap>
      {full && singleCaption}
      {adjustable && (
        <Tap
          ref={shadesRef}
          label={'Colors for ' + basic.label}
          hint={many ? colors.join(', ') : already ? color + ' already owned' : color}
          on={() => palette('shades')}
          selected={editing}
          hover={{ backgroundColor: lilac }}
          style={[
            center,
            { minHeight: 46, gap: 3, borderRadius: 10, backgroundColor: editing ? lilac : paper },
          ]}
        >
          {caption}
        </Tap>
      )}
    </View>
  )
}

function Palette({ basic, colors, owned, toggle, done }: Selection & { done: () => void }) {
  const { width, height } = useWindowDimensions()
  const columns = width >= 560 ? 8 : 4
  const narrow = width < 360
  const compact = height < 510
  const photos = !compact || columns === 8
  const taken = basic.colors.map((color) => owned.has(basicKey(basic.template, color)))
  const complete = taken.every(Boolean)
  const controls = useRef<(View | null)[]>([])
  const finish = useRef<View>(null)
  // The footer is rendered after the entire catalog in the sheet. Jump
  // directly to the first available shade and skip owned shades on arrows.
  useLayoutEffect(() => {
    focus(controls.current.find(Boolean) ?? finish.current)
  }, [])
  function navigate(event: React.KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const step: Record<string, number> = {
      ArrowRight: 1,
      ArrowLeft: -1,
      ArrowUp: -columns,
      ArrowDown: columns,
    }
    const offset = step[event.key]
    if (!offset) return
    const refs = controls.current
    const current = refs.findIndex((node) => Object.is(node, event.target))
    if (current < 0) return
    event.preventDefault()
    for (let i = current + offset; i >= 0 && i < refs.length; i += offset) {
      if (refs[i]) return focus(refs[i])
    }
  }
  return (
    <View style={{ gap: compact ? 6 : 12 }}>
      <View style={[row, { gap: narrow ? 7 : 11 }]}>
        <View style={{ flex: 1, gap: 2 }} accessibilityLiveRegion="polite">
          <T f="s" size={narrow ? 15 : 16}>
            {basic.label} · {complete ? 'All owned' : colors.length + ' selected'}
          </T>
          {!compact && (
            <T size={13} color={muted}>
              {complete ? 'Every shade is in your wardrobe.' : 'Pick each color you own.'}
            </T>
          )}
        </View>
        <Tap
          ref={finish}
          label="Done"
          on={done}
          style={[
            center,
            { backgroundColor: ink, borderRadius: 13, minHeight: 44, paddingHorizontal: 18 },
          ]}
        >
          <T f="s" color={paper}>
            Done
          </T>
        </Tap>
      </View>
      <View
        {...(Platform.OS === 'web' ? { onKeyDown: navigate } : {})}
        style={[
          row,
          { alignItems: 'stretch', flexWrap: 'wrap', rowGap: compact ? 4 : 9, marginHorizontal: -4 },
        ]}
      >
        {basic.colors.map((color, i) => {
          const already = taken[i]
          const selected = colors.includes(color)
          return (
            <View key={color} style={{ width: columns === 8 ? '12.5%' : '25%', paddingHorizontal: 4 }}>
              <Tap
                ref={(node) => {
                  controls.current[i] = already ? null : node
                }}
                label={basic.label + ' in ' + color}
                hint={already ? 'Already in your wardrobe' : undefined}
                selected={selected}
                disabled={already}
                on={() => toggle(color)}
                style={[center, { minHeight: 44, gap: 4, borderRadius: 10 }]}
              >
                <View
                  style={[
                    center,
                    {
                      padding: photos ? 5 : 2,
                      height: photos ? (compact ? 40 : narrow ? 48 : 55) : 27,
                      width: '100%',
                      borderWidth: 1.5,
                      borderRadius: 11,
                      borderColor: selected ? accent : 'transparent',
                      backgroundColor: selected ? lilac : tile,
                    },
                  ]}
                >
                  {photos ? (
                    <Preview template={basic.template} color={color} />
                  ) : (
                    <Dot color={color} size={19} />
                  )}
                  {(selected || already) && (
                    <View
                      style={[
                        center,
                        {
                          position: 'absolute',
                          right: 0,
                          top: 0,
                          backgroundColor: already ? ink : accent,
                          borderRadius: 10,
                          height: 17,
                          width: 17,
                        },
                      ]}
                    >
                      <Check size={12} color={paper} strokeWidth={3} />
                    </View>
                  )}
                </View>
                <T f={selected ? 's' : 'm'} color={selected ? accent : already ? ink : muted} size={12}>
                  {color}
                </T>
              </Tap>
              {already && (
                <T f="s" color={muted} size={11} style={{ textAlign: 'center' }}>
                  Owned
                </T>
              )}
            </View>
          )
        })}
      </View>
    </View>
  )
}

// Point to the missing slot without adding anything automatically. A shopping
// check needs a base around that item, even if a different outfit exists.
function FirstLook({
  owned,
  candidate,
  choices,
  filter,
  show,
}: Pick<Props, 'owned' | 'candidate'> & {
  choices: BasicChoice[]
  filter: Filter
  show: (category: Category) => void
}) {
  const available = candidate ? [...owned, candidate] : owned
  const required = candidate ? [candidate.id] : []
  if (available.some((p) => !p.laundry) && !wardrobeGap(available, required)) return null
  const pieces = choices.map(({ template, color }, i) => basicPiece(template, color, 'preview-' + i))
  const pool = [...available, ...pieces]
  const gap = wardrobeGap(pool, required)
  const ready = !gap && pool.some((p) => !p.laundry)
  const target = gap?.category
  const suggestion = gap?.action ? gap.action + ' for an outfit' : undefined
  if (target && target !== filter && suggestion)
    return (
      <Tap label={suggestion} on={() => show(target)} style={[row, { gap: 7, minHeight: 44 }]}>
        <Sparkles size={16} color={accent} />
        <T color={accent} f="s" size={14} style={{ flexShrink: 1 }}>
          {suggestion}
        </T>
        <ArrowRight size={16} color={accent} />
      </Tap>
    )
  return (
    <View style={[row, { gap: 7, minHeight: 44 }]} accessibilityLiveRegion="polite">
      {ready ? <Check size={17} color="#14624c" /> : <Sparkles size={16} color={accent} />}
      <T color={ready ? '#14624c' : muted} f="m" size={13} style={{ flexShrink: 1, lineHeight: 18 }}>
        {ready
          ? 'You have the pieces for an outfit.'
          : gap?.laundry
            ? 'A piece you need is in the laundry.'
            : (suggestion ??
              (pool.some((p) => p.category === 'Shoes' && !p.laundry)
                ? 'Try a dress or a top and bottoms.'
                : 'Start with a top, bottoms and shoes.'))}
      </T>
    </View>
  )
}

export function Basics({ owned, back, onBatch, candidate, initialCategory, initialChoices }: Props) {
  const { width, height, fontScale } = useWindowDimensions()
  const short = height < 510
  const landscape = short && width >= 500
  const compact = width < 420 || short
  const cols = width < 310 || (fontScale > 1.15 && width < 410) ? 2 : width < 530 ? 3 : 4
  const gap = width < 360 ? 8 : compact ? 10 : 14
  const [filter, setFilter] = useState<Filter>(initialCategory ?? 'All')
  const [choices, setChoices] = useState<BasicChoice[]>(initialChoices ?? [])
  const [cleared, setCleared] = useState<BasicChoice[]>([])
  const [editing, edit] = useState<{ basic: Basic; trigger: Trigger }>()
  const triggerRef = useRef<View>(null)
  const firstRef = useRef<View>(null)
  const existing = useMemo(() => ownedBasicKeys(owned), [owned])
  const suggestions = useMemo(() => suggestedBasics(owned, candidate), [owned, candidate])
  const items = filter === 'All' ? suggestions : suggestions.filter((b) => b.category === filter)
  const total = choices.length
  function showCategory(category: Category) {
    setFilter(category)
    requestAnimationFrame(() => focus(firstRef.current))
  }
  function done() {
    // Let the tray shrink before the browser decides whether to scroll
    // back to the trigger. Otherwise it jumps even for the first row.
    const trigger = triggerRef.current
    edit(undefined)
    if (trigger) requestAnimationFrame(() => focus(trigger))
  }
  useSheetPage(filter)
  useSheetDismiss(editing ? done : undefined)
  const confirmDiscard = useUnsavedSheet(!!total && !editing, 'your selected basics')
  function colorsFor(b: Basic) {
    return choices.filter((x) => x.template === b.template).map((x) => x.color)
  }
  function toggle(template: string, color: string) {
    if (existing.has(basicKey(template, color))) return
    if (cleared.length) setCleared([])
    setChoices((current) => {
      const next = current.filter((x) => x.template !== template || x.color !== color)
      return next.length === current.length ? [...current, { template, color }] : next
    })
  }
  function save() {
    const pieces = collectBasics(choices, owned, () => Crypto.randomUUID())
    if (pieces.length) onBatch(pieces)
  }
  const perRow = width / fontScale < 300 ? 3 : width < (landscape ? 555 : 680) ? 4 : 8
  const groups = Array.from({ length: Math.ceil(filters.length / perRow) }, (_, i) =>
    filters.slice(i * perRow, (i + 1) * perRow),
  )
  return (
    <>
      <View style={[landscape && row, { gap: short ? 7 : 12 }]}>
        <View style={[row, { gap: 12 }]}>
          {(editing || back) && (
            <Tap
              on={editing ? done : () => back && confirmDiscard(back)}
              label={editing ? 'Back to basics' : 'Back to add item'}
              style={[center, { width: 44, height: 44, borderRadius: 22, backgroundColor: tile }]}
            >
              <ArrowLeft size={18} color={ink} />
            </Tap>
          )}
          {!landscape &&
            (candidate ? (
              <>
                <View style={{ flex: 1, gap: 3 }}>
                  <T f="s" size={14} lines={2}>
                    Checking {candidate.name}
                  </T>
                  <T size={13} color={muted}>
                    {filter === candidate.category
                      ? 'Pick similar pieces you own to compare.'
                      : 'Pick what you own to see how it pairs.'}
                  </T>
                </View>
                <View
                  style={{ width: 44, height: 47, backgroundColor: lilac, padding: 4, borderRadius: 10 }}
                >
                  <Photo item={candidate} />
                </View>
              </>
            ) : (
              <T size={14} color={muted} style={{ lineHeight: 20, flex: 1 }}>
                Pick pieces you own. Tap a color to see all shades.
              </T>
            ))}
        </View>
        <View style={{ gap: 6, flexShrink: 1, flexGrow: 1 }}>
          {groups.map((group) => (
            <View key={group[0]} style={[row, { gap: landscape ? 4 : 6, flexWrap: 'wrap' }]}>
              {group.map((name) => {
                const active = filter === name
                return (
                  <Tap
                    key={name}
                    on={() => {
                      setFilter(name)
                      edit(undefined)
                    }}
                    label={'Show ' + name + ' basics'}
                    selected={active}
                    hitSlop={landscape ? 2 : 3}
                    hover={{ backgroundColor: active ? ink : lilac, borderColor: active ? ink : lilac }}
                    style={[
                      center,
                      {
                        minHeight: 38,
                        flexGrow: 1,
                        borderWidth: 1,
                        borderRadius: 20,
                        paddingHorizontal: width < 360 || landscape ? 3 : 6,
                        backgroundColor: active ? ink : paper,
                        borderColor: active ? ink : line,
                      },
                    ]}
                  >
                    <T size={compact ? 12.5 : 13} f="m" color={active ? paper : ink}>
                      {name}
                    </T>
                  </Tap>
                )
              })}
            </View>
          ))}
        </View>
      </View>
      <View style={{ gap }}>
        {Array.from({ length: Math.ceil(items.length / cols) }, (_, i) => (
          <View key={i} style={{ flexDirection: 'row', gap }}>
            {Array.from({ length: cols }, (_, j) => {
              const b = items[i * cols + j]
              if (!b) return <View key={j} style={{ flex: 1 }} />
              const trigger = editing?.basic === b ? editing.trigger : null
              return (
                <Tile
                  key={b.template}
                  basic={b}
                  imageRef={trigger === 'image' ? triggerRef : i === 0 && j === 0 ? firstRef : undefined}
                  shadesRef={trigger === 'shades' ? triggerRef : undefined}
                  colors={colorsFor(b)}
                  compact={compact}
                  short={height < 550}
                  owned={existing}
                  editing={!!trigger}
                  palette={(from) => (trigger ? done() : edit({ basic: b, trigger: from }))}
                  toggle={(color) => {
                    edit(undefined)
                    toggle(b.template, color)
                  }}
                />
              )
            })}
          </View>
        ))}
      </View>
      <SheetFooter>
        {editing ? (
          <Palette
            key={editing.basic.template}
            basic={editing.basic}
            colors={colorsFor(editing.basic)}
            owned={existing}
            toggle={(color) => toggle(editing.basic.template, color)}
            done={done}
          />
        ) : (
          <View style={{ gap: 2 }}>
            {!short && !(candidate && initialCategory === candidate.category) && (
              <FirstLook
                owned={owned}
                candidate={candidate}
                choices={choices}
                filter={filter}
                show={showCategory}
              />
            )}
            <View style={[spread, { gap: width < 360 ? 6 : 12 }]}>
              <View accessibilityLiveRegion="polite" style={{ flexShrink: 1 }}>
                <T f="s" size={width < 360 ? 14 : 15}>
                  {total} selected
                </T>
              </View>
              {(total > 0 || !!cleared.length) && (
                <Tap
                  label={total ? 'Clear selection' : 'Undo clear selection'}
                  on={() => {
                    setChoices(cleared)
                    setCleared(choices)
                  }}
                  style={[center, { minWidth: 44, minHeight: 44 }]}
                >
                  <T f="m" color={accent} size={14}>
                    {total ? 'Clear' : 'Undo'}
                  </T>
                </Tap>
              )}
              <Action
                label={total ? 'Add ' + total + (total === 1 ? ' item' : ' items') : 'Add to wardrobe'}
                on={save}
                disabled={!total}
                icon={total && width >= 360 ? Check : undefined}
                style={{
                  minWidth: width < 360 ? '45%' : '48%',
                  paddingHorizontal: width < 360 ? 13 : 17,
                }}
              />
            </View>
          </View>
        )}
      </SheetFooter>
    </>
  )
}
