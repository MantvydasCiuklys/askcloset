import React, { useMemo, useState } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { ArrowLeft, Check, ChevronDown, Plus } from 'lucide-react-native'
import * as Crypto from 'expo-crypto'
import type { Category, Piece } from './stylist'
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
  owned: Piece[]
  onBatch: (items: Piece[]) => void
  back: () => void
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

function Tile({
  basic,
  colors,
  owned,
  editing,
  toggle,
  palette,
  compact,
}: {
  basic: Basic
  colors: string[]
  owned: Set<string>
  editing: boolean
  toggle: (color: string) => void
  palette: () => void
  compact: boolean
}) {
  const count = colors.length
  const color = colors[colors.length - 1] ?? basic.color
  const already = owned.has(basicKey(basic.template, color))
  const active = count > 0
  const adjustable = basic.colors.length > 1
  const many = count > 1
  const label = basicName(basic, color)
  const preview = basicPiece(basic.template, color, 'preview-' + basic.template)
  return (
    <View style={{ flex: 1, gap: 5 }}>
      <Tap
        label={many ? 'Manage ' + basic.label : label}
        selected={active}
        disabled={already && !adjustable}
        on={already || many ? palette : () => toggle(color)}
        hover={{ borderColor: accent }}
        style={[
          center,
          {
            aspectRatio: 1.04,
            width: '100%',
            padding: compact ? 9 : 13,
            borderRadius: 15,
            borderWidth: 1.5,
            borderColor: active || editing ? accent : 'transparent',
            backgroundColor: active ? lilac : tile,
          },
        ]}
      >
        <Photo item={preview} shadow />
        <View
          style={[
            center,
            {
              position: 'absolute',
              top: 6,
              right: 6,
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
      </Tap>
      <View style={center}>
        <T size={compact ? 13 : 14} f="s" lines={1}>
          {basic.label}
        </T>
        {adjustable ? (
          <Tap
            label={'Colors for ' + basic.label}
            on={palette}
            selected={editing}
            style={[row, center, { gap: 4, minHeight: 31, paddingHorizontal: 3, width: '100%' }]}
          >
            <Dot color={color} />
            <T
              size={compact ? 12 : 13}
              f="m"
              lines={1}
              color={already || active || editing ? accent : muted}
              style={{ flexShrink: 1 }}
            >
              {already ? 'Owned' : many ? count + ' colors' : color}
            </T>
            <ChevronDown size={13} color={muted} />
          </Tap>
        ) : (
          <View style={[row, center, { gap: 4, minHeight: 31 }]}>
            <Dot color={color} />
            <T size={compact ? 12 : 13} color={already ? accent : muted}>
              {already ? 'Owned' : color}
            </T>
          </View>
        )}
      </View>
    </View>
  )
}

function Palette({
  basic,
  colors,
  owned,
  toggle,
  done,
}: {
  basic: Basic
  colors: string[]
  owned: Set<string>
  toggle: (color: string) => void
  done: () => void
}) {
  const { width, height } = useWindowDimensions()
  const wide = width >= 560
  const narrow = width < 360
  const compact = height < 550
  const last = colors[colors.length - 1] ?? basic.color
  const preview = basicPiece(basic.template, last, 'preview-' + basic.template)
  return (
    <View style={{ gap: compact ? 7 : 13 }}>
      <View style={[row, { gap: narrow ? 7 : 11 }]}>
        {(!compact || width > 450) && (
          <View
            style={{
              width: compact ? 40 : narrow ? 42 : 50,
              aspectRatio: 1,
              backgroundColor: tile,
              borderRadius: 11,
              padding: 5,
            }}
          >
            <Photo item={preview} />
          </View>
        )}
        <View style={{ flex: 1, gap: 3 }}>
          <T f="s" size={narrow ? 14 : 16}>
            {basic.label} · {colors.length} selected
          </T>
          {!compact && (
            <T size={13} color={muted}>
              {narrow ? 'Tap your colors.' : 'Tap each color you own.'}
            </T>
          )}
        </View>
        <Action label="Done" on={done} style={{ height: 40, paddingHorizontal: narrow ? 10 : 14 }} />
      </View>
      <View style={[row, { alignItems: 'flex-start', flexWrap: 'wrap', rowGap: compact ? 3 : 9 }]}>
        {basic.colors.map((color) => {
          const taken = owned.has(basicKey(basic.template, color))
          const selected = colors.includes(color)
          return (
            <Tap
              key={color}
              label={basic.label + ' in ' + color}
              selected={selected}
              disabled={taken}
              on={() => toggle(color)}
              style={[center, { width: wide ? '12.5%' : '25%', gap: 3, minHeight: 44 }]}
            >
              <View
                style={[
                  center,
                  {
                    borderWidth: 2,
                    borderRadius: 20,
                    borderColor: selected ? accent : 'transparent',
                    padding: 2,
                  },
                ]}
              >
                <Dot color={color} size={compact ? 21 : 28} />
                {(selected || taken) && (
                  <View
                    style={[
                      center,
                      {
                        position: 'absolute',
                        right: -4,
                        top: -3,
                        backgroundColor: accent,
                        borderRadius: 10,
                        height: 16,
                        width: 16,
                      },
                    ]}
                  >
                    <Check size={12} color={paper} strokeWidth={3} />
                  </View>
                )}
              </View>
              <T f={selected ? 's' : 'm'} color={selected ? accent : taken ? ink : muted} size={12}>
                {color}
              </T>
              {taken && (
                <T f="s" size={11}>
                  Owned
                </T>
              )}
            </Tap>
          )
        })}
      </View>
    </View>
  )
}

export function Basics({ owned, back, onBatch, candidate, initialCategory }: Props) {
  const { width, height } = useWindowDimensions()
  const short = height < 460
  const compact = width < 420 || short
  const cols = width < 360 ? 2 : width < 530 ? 3 : 4
  const gap = compact ? 10 : 14
  const [filter, setFilter] = useState<Filter>(initialCategory ?? 'All')
  const [choices, setChoices] = useState<BasicChoice[]>([])
  const [editing, edit] = useState<Basic>()
  const existing = useMemo(() => ownedBasicKeys(owned), [owned])
  const suggestions = useMemo(() => suggestedBasics(owned, candidate), [owned, candidate])
  const items = filter === 'All' ? suggestions : suggestions.filter((b) => b.category === filter)
  function colorsFor(b: Basic) {
    return choices.filter((x) => x.template === b.template).map((x) => x.color)
  }
  function toggle(template: string, color: string) {
    if (existing.has(basicKey(template, color))) return
    setChoices((current) => {
      const next = current.filter((x) => x.template !== template || x.color !== color)
      return next.length === current.length ? [...current, { template, color }] : next
    })
  }
  function save() {
    const pieces = collectBasics(choices, owned, () => Crypto.randomUUID())
    if (pieces.length) onBatch(pieces)
  }
  const total = choices.length
  return (
    <>
      <View style={short ? [row, { gap: 8 }] : { gap: 13 }}>
        <View style={[row, { gap: 13 }]}>
          <Tap
            on={back}
            label="Back to add item"
            style={[center, { minWidth: 36, height: 36, borderRadius: 18, backgroundColor: tile }]}
          >
            <ArrowLeft size={17} color={ink} />
          </Tap>
          {!short &&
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
                Tap a piece or its color. You can add your own photos later.
              </T>
            ))}
        </View>
        <View style={[row, { gap: short ? 3 : 6, flexShrink: 1, flexWrap: 'wrap' }]}>
          {filters.map((name) => {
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
                style={[
                  center,
                  {
                    minHeight: 34,
                    minWidth: 34,
                    borderWidth: 1,
                    borderRadius: 20,
                    paddingHorizontal: short ? 5 : width < 360 ? 6 : compact ? 10 : 12,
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
      </View>
      <View style={{ gap: gap + 3 }}>
        {Array.from({ length: Math.ceil(items.length / cols) }, (_, i) => (
          <View key={i} style={{ flexDirection: 'row', gap }}>
            {Array.from({ length: cols }, (_, j) => {
              const b = items[i * cols + j]
              return b ? (
                <Tile
                  key={b.template}
                  basic={b}
                  colors={colorsFor(b)}
                  compact={compact}
                  owned={existing}
                  editing={editing === b}
                  palette={() => edit(editing === b ? undefined : b)}
                  toggle={(color) => {
                    edit(undefined)
                    toggle(b.template, color)
                  }}
                />
              ) : (
                <View key={j} style={{ flex: 1 }} />
              )
            })}
          </View>
        ))}
      </View>
      <SheetFooter>
        {editing ? (
          <Palette
            basic={editing}
            colors={colorsFor(editing)}
            owned={existing}
            toggle={(color) => toggle(editing.template, color)}
            done={() => edit(undefined)}
          />
        ) : (
          <View style={[spread, { gap: 15 }]}>
            <View style={{ gap: 2 }}>
              <T f="s" size={15}>
                {total} selected
              </T>
              {total > 0 && (
                <Tap label="Clear selection" on={() => setChoices([])} style={{ paddingVertical: 3 }}>
                  <T f="m" color={accent} size={13}>
                    Clear
                  </T>
                </Tap>
              )}
            </View>
            <Action
              label={total ? 'Add ' + total + (total === 1 ? ' item' : ' items') : 'Add to wardrobe'}
              on={save}
              disabled={!total}
              icon={total ? Check : undefined}
              style={{ minWidth: '52%', paddingHorizontal: 13 }}
            />
          </View>
        )}
      </SheetFooter>
    </>
  )
}
