import React, { useMemo, useState } from 'react'
import { Keyboard, Platform, TextInput, View, useWindowDimensions } from 'react-native'
import * as Crypto from 'expo-crypto'
import { ArrowLeft, ArrowRight, Check, Palette, Pencil, Shirt, ShieldCheck } from 'lucide-react-native'
import { basicColors } from './basicColors'
import { basicCatalog } from './basics'
import { type ClosetEdit, type ClosetRow, closetList, closetListLimit } from './closetList'
import { euro } from './journal'
import { wardrobeGap, type Piece } from './stylist'
import { ChoiceField } from './ChoiceField'
import {
  Action,
  Photo,
  Round,
  SheetFooter,
  SheetStep,
  T,
  Tap,
  accent,
  center,
  font,
  ink,
  line,
  muted,
  paper,
  row,
  tile,
  useSheetDismiss,
  useSheetWidth,
  useUnsavedSheet,
} from './ui'

const types = ['Choose type', ...basicCatalog.map((b) => b.label).sort()]
const colors = ['Choose color', ...Object.keys(basicColors).sort()]
const example = 'White tee, blue jeans €40 and white sneakers'
type Corrections = Record<string, ClosetEdit>
type Picks = Record<string, boolean>
type Draft = { text: string; edits: Corrections; picks: Picks }
type Props = { owned: Piece[]; back: () => void; save: (pieces: Piece[]) => void }

function Header({ title, label, back }: { title: string; label: string; back: () => void }) {
  return (
    <View style={[row, { gap: 10 }]}>
      <Round
        label={label}
        on={back}
        icon={ArrowLeft}
        size={44}
        style={{ backgroundColor: tile, borderWidth: 0 }}
      />
      <T f="s" size={18} style={{ flexShrink: 1 }}>
        {title}
      </T>
    </View>
  )
}

function ListInput({
  value,
  change,
  submit,
  back,
  changed,
}: {
  value: string
  change: (value: string) => void
  submit: () => void
  back: () => void
  changed: boolean
}) {
  const { width, height, fontScale } = useWindowDimensions()
  const [focused, focus] = useState(false)
  const compact = height < 490
  const split = compact && width >= 520 && fontScale <= 1.25
  // Don't truncate a paste. An over-limit list needs an explanation before review.
  const { error, rows } = useMemo(() => closetList(value), [value])
  return (
    <>
      <View style={{ flexDirection: split ? 'row' : 'column', gap: split ? 16 : 12 }}>
        <View style={{ gap: split ? 7 : 12, ...(split && { flex: 1 }) }}>
          <Header label="Back to add item" title="Add a list" back={back} />
          <T size={split ? 14 : 15} style={{ lineHeight: split ? 19 : 21 }}>
            Type or paste up to {closetListLimit} items with colors. Separate them with commas or new
            lines.
          </T>
        </View>
        <View style={{ gap: split ? 6 : 10, ...(split && { flex: 1.28 }) }}>
          <TextInput
            {...(Platform.OS === 'web' && { dataSet: { focusBorder: 'true' } })}
            multiline
            textAlignVertical="top"
            accessibilityLabel="Clothes you own"
            placeholder={example}
            value={value}
            onChangeText={change}
            placeholderTextColor={muted}
            selectionColor={accent}
            onFocus={() => focus(true)}
            onBlur={() => focus(false)}
            autoCorrect={false}
            autoComplete="off"
            style={{
              fontFamily: font.r,
              fontSize: 16,
              lineHeight: 23,
              color: ink,
              backgroundColor: paper,
              borderRadius: 14,
              height: split ? 89 : compact ? 98 : height < 650 ? 136 : 168,
              padding: focused ? 13 : 14,
              borderWidth: focused ? 2 : 1,
              borderColor: error ? '#923050' : focused ? accent : '#d7d4da',
              ...(Platform.OS === 'web' && { outlineWidth: 0 }),
            }}
          />
          <View accessibilityLiveRegion="polite" style={[row, { gap: 8 }]}>
            {!error && !changed && <ShieldCheck size={17} color={muted} />}
            <T color={error ? '#923050' : muted} size={13} style={{ flex: 1, lineHeight: 19 }}>
              {error ||
                (changed
                  ? 'Reviewing new text will reset your previous selections and edits.'
                  : split
                    ? 'Your list stays on this device.'
                    : 'Your list stays on this device. Only the pieces you choose are saved.')}
            </T>
          </View>
        </View>
      </View>
      <SheetFooter>
        <Action
          label="Review list"
          disabled={!rows.length}
          icon={ArrowRight}
          style={{ flexDirection: 'row-reverse' }}
          on={() => {
            Keyboard.dismiss()
            submit()
          }}
        />
      </SheetFooter>
    </>
  )
}

function blocked(item: ClosetRow) {
  return !item.piece
}
function included(item: ClosetRow, picks: Picks) {
  return !blocked(item) && (picks[item.key] ?? item.status === 'ready')
}

function Entry({
  item,
  typed,
  active,
  toggle,
  edit,
}: {
  item: ClosetRow
  typed?: string
  active: boolean
  toggle: () => void
  edit: () => void
}) {
  const name =
    item.piece?.name ||
    // Without a type, a color alone would say less than the person's own words.
    (item.basic ? [item.color, item.basic.label].filter(Boolean).join(' ') : typed) ||
    'Unrecognized item'
  const price = item.piece?.paidCents
  const detail = [
    item.message || item.piece?.material || item.basic?.category,
    price === undefined ? '' : euro(price),
  ]
    .filter(Boolean)
    .join(' · ')
  const disabled = blocked(item)
  return (
    <View
      style={[
        row,
        {
          gap: 5,
          paddingVertical: 5,
          paddingLeft: 11,
          paddingRight: 4,
          borderWidth: 1,
          borderColor: active ? '#dcd1ee' : line,
          backgroundColor: active ? '#faf8fe' : paper,
          borderRadius: 14,
        },
      ]}
    >
      <Tap
        on={disabled ? edit : toggle}
        selected={disabled ? undefined : active}
        label={disabled ? 'Review entry ' + item.number + ', ' + name : 'Include ' + name}
        hint={detail}
        style={[row, { gap: 9, flex: 1, minHeight: 62, paddingVertical: 4 }]}
      >
        <View
          style={[
            center,
            {
              width: 19,
              height: 19,
              borderRadius: 6,
              borderWidth: 1.5,
              borderColor: active ? accent : disabled ? line : muted,
              backgroundColor: active ? accent : disabled ? tile : paper,
            },
          ]}
        >
          {active && <Check size={14} color={paper} strokeWidth={3} />}
        </View>
        <View style={[center, { width: 39, height: 48 }]}>
          {item.piece ? <Photo item={item.piece} /> : <Shirt color={muted} size={24} />}
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <T f="s" size={14}>
            {item.number}. {name}
          </T>
          {!!detail && (
            <T
              size={13}
              color={item.status === 'review' && !active ? '#824913' : muted}
              style={{ lineHeight: 18 }}
            >
              {detail}
            </T>
          )}
          {item.status === 'review' && !!typed && typed !== name && (
            <T size={13} color={muted} lines={1}>
              You typed: {typed}
            </T>
          )}
        </View>
      </Tap>
      <Round
        label={'Edit entry ' + item.number}
        plain
        icon={Pencil}
        size={44}
        on={edit}
        style={{ backgroundColor: 'transparent' }}
      />
    </View>
  )
}

function EditEntry({
  item,
  typed,
  change,
  apply,
  cancel,
  clash,
}: {
  item: ClosetRow
  typed?: string
  change: (edit: ClosetEdit) => void
  apply: () => void
  cancel: () => void
  clash: boolean
}) {
  const { height, width, fontScale } = useWindowDimensions()
  const short = height < 500
  const split = short && width >= 520 && fontScale <= 1.25
  const warning = clash ? 'You already selected this piece in another entry.' : item.message
  return (
    <>
      <View style={{ flexDirection: split ? 'row' : 'column', gap: split ? 16 : 14 }}>
        <View style={{ gap: split ? 8 : 14, ...(split && { flex: 1 }) }}>
          <Header title={'Entry ' + item.number} label="Back to review" back={cancel} />
          <View
            style={[
              row,
              { gap: split ? 8 : 14, padding: split ? 9 : 12, borderRadius: 15, backgroundColor: tile },
            ]}
          >
            <View style={[center, { height: short ? 52 : 78, width: short ? 48 : 68 }]}>
              {item.piece ? <Photo item={item.piece} /> : <Shirt size={33} color={muted} />}
            </View>
            <View style={{ flex: 1, gap: 5 }}>
              <T f="s" size={16}>
                {item.piece?.name || 'Choose the closest match'}
              </T>
              {(!split || !!warning) && (
                <T color={muted} size={split ? 13 : 14} style={{ lineHeight: split ? 17 : 19 }}>
                  {warning || 'You can replace the illustration with your photo later.'}
                </T>
              )}
            </View>
          </View>
          {!!typed && (
            <T size={13} color={muted} lines={2}>
              You typed: {typed}
            </T>
          )}
          {!!item.material && (
            <View
              style={[row, { marginVertical: split ? -6 : 0, justifyContent: 'space-between', gap: 8 }]}
            >
              <T size={14} color={muted} style={{ flexShrink: 1 }}>
                Material · {item.material}
              </T>
              <Tap
                label="Remove material"
                on={() => change({ material: '' })}
                style={[center, { minHeight: 44 }]}
              >
                <T size={14} color={accent} f="s">
                  Remove
                </T>
              </Tap>
            </View>
          )}
        </View>
        <View style={{ gap: split ? 8 : 14, ...(split && { flex: 1 }) }}>
          <View style={row}>
            <ChoiceField
              name="Item type"
              icon={Shirt}
              list={item.basic ? types.slice(1) : types}
              value={item.basic?.label || types[0]}
              onChange={(label) => {
                const basic = basicCatalog.find((b) => b.label === label)
                if (basic) change({ basic })
              }}
            />
          </View>
          <View style={row}>
            <ChoiceField
              name="Color"
              icon={Palette}
              list={item.color ? colors.slice(1) : colors}
              value={item.color || colors[0]}
              onChange={(color) => {
                if (color !== colors[0]) change({ color })
              }}
            />
          </View>
        </View>
      </View>
      <SheetFooter>
        <Action label="Include in list" icon={Check} on={apply} disabled={blocked(item)} />
      </SheetFooter>
    </>
  )
}

export function ClosetList({ owned, back, save }: Props) {
  const { width, height } = useWindowDimensions()
  useSheetWidth(height < 500 && width >= 520 ? 654 : undefined)
  const [value, write] = useState('')
  const [draft, setDraft] = useState<Draft>({ text: '', edits: {}, picks: {} })
  const [review, show] = useState(false)
  const [editing, edit] = useState<{ key: string; details: ClosetEdit }>()
  const { text, edits, picks } = draft
  const { rows, typed } = useMemo(() => closetList(text, owned, edits), [text, owned, edits])
  const selected = rows.filter((item) => included(item, picks))
  const page = editing ? 'edit' : review ? 'review' : 'input'
  const cancel = () => edit(undefined)
  const returnToInput = () => show(false)
  useSheetDismiss(editing ? cancel : review ? returnToInput : undefined)
  const confirm = useUnsavedSheet(!!value.trim() || !!text, 'your list of clothes')
  // A new line or comma leaves all preceding rows and their occurrence keys
  // intact. Never transfer an edit to a rewritten, unrelated description.
  const prior = text.trim()
  const extended = value.trim()
  const keepsRows =
    extended === prior ||
    (extended.startsWith(prior) &&
      /^[ \t]*[,;\r\n•]/.test(extended.slice(prior.length)) &&
      !/(?:https?:\/\/|\S+[?@=])[^\s]*$/i.test(prior))
  const changed = !keepsRows && (Object.keys(picks).length > 0 || Object.keys(edits).length > 0)
  function parse() {
    if (value !== text)
      setDraft(keepsRows ? { ...draft, text: value } : { text: value, edits: {}, picks: {} })
    show(true)
  }
  function finish() {
    const pieces = selected.flatMap((item) =>
      item.piece ? [{ ...item.piece, id: Crypto.randomUUID() }] : [],
    )
    if (pieces.length) save(pieces)
  }
  function render() {
    if (!review)
      return (
        <ListInput
          value={value}
          change={write}
          submit={parse}
          back={() => confirm(back)}
          changed={changed}
        />
      )
    if (editing) {
      const { key, details } = editing
      const next = { ...edits, [key]: details }
      const corrected = closetList(text, owned, next).rows
      const item = corrected.find((entry) => entry.key === key)
      // Editing an earlier entry must never silently deselect a later pick.
      const clash = corrected.some(
        (entry) =>
          entry.key !== key &&
          entry.status === 'repeat' &&
          selected.some((other) => entry.key === other.key),
      )
      if (item)
        return (
          <EditEntry
            item={item}
            typed={typed?.[item.number - 1]}
            cancel={cancel}
            clash={clash}
            change={(patch) => edit({ key, details: { ...details, ...patch } })}
            apply={() => {
              // Keep unselected duplicates out even if the original was changed.
              const snapshot = Object.fromEntries(rows.map((i) => [i.key, included(i, picks)]))
              setDraft({ text, edits: next, picks: { ...snapshot, [key]: true } })
              cancel()
            }}
          />
        )
    }
    const count = selected.length
    const omitted = rows.length - count
    const hint =
      !owned.length && !omitted
        ? (wardrobeGap(selected.flatMap((entry) => (entry.piece ? [entry.piece] : [])))?.hint ??
          'You have the pieces for an outfit. Check the shapes and colors.')
        : undefined
    return (
      <>
        <View
          style={{
            flexDirection: height < 500 && width >= 520 ? 'row' : 'column',
            gap: 10,
            alignItems: height < 500 && width >= 520 ? 'center' : undefined,
          }}
        >
          <Header label="Edit list" title="Review your list" back={returnToInput} />
          <T color={muted} size={14} style={{ lineHeight: 20, flexShrink: 1 }}>
            {omitted
              ? 'Only checked pieces will be added. Tap the pencil to correct a match.'
              : (hint ?? 'Check the shapes and colors. You can add your own photos later.')}
          </T>
        </View>
        <View style={{ gap: 10 }}>
          {rows.map((item) => (
            <Entry
              key={item.key}
              item={item}
              typed={typed?.[item.number - 1]}
              active={included(item, picks)}
              edit={() => edit({ key: item.key, details: edits[item.key] ?? {} })}
              toggle={() =>
                setDraft({ ...draft, picks: { ...picks, [item.key]: !included(item, picks) } })
              }
            />
          ))}
        </View>
        <SheetFooter>
          <View style={{ gap: 8 }}>
            {!!omitted && (
              <View accessibilityLiveRegion="polite">
                <T size={13} color={muted} style={{ textAlign: 'center' }}>
                  {count} selected · {omitted} left out
                </T>
              </View>
            )}
            <Action
              label={
                count === 1 ? 'Add 1 item' : count ? 'Add ' + count + ' items' : 'Select items to add'
              }
              icon={Check}
              disabled={!count}
              on={finish}
            />
          </View>
        </SheetFooter>
      </>
    )
  }
  return (
    <>
      <SheetStep page={page} restore={page === 'review'} />
      {render()}
    </>
  )
}
