import React, { useMemo, useState } from 'react'
import { TextInput, View, useWindowDimensions } from 'react-native'
import { ArrowRight, Link2, PencilLine, Plus, Upload, X } from 'lucide-react-native'
import * as Crypto from 'expo-crypto'
import type { Check } from './checks'
import { euro, pastedLink, productLink, type ShoppingEntry } from './journal'
import { looksDifferent } from './kinds'
import { linkMatches, type LinkMatch } from './linkMatches'
import { productHint } from './productHint'
import { describedPiece } from './describeFind'
import type { Piece } from './stylist'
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
  line,
  muted,
  row,
  useSheetDismiss,
  useUnsavedSheet,
} from './ui'

type LinkProps = {
  initial?: string
  // The text that came with a shared link.
  words?: string
  guest: boolean
  recent: Check[]
  entries: ShoppingEntry[]
  onResume: (id: string) => void
  onSaved: (entry: ShoppingEntry) => void
  onPhoto: (url: string) => void
  onDescribe: (url: string, words?: string) => void
  onCheck: (piece: Piece, url: string) => void
  close: () => void
}

export function LinkFind(props: LinkProps) {
  return (
    <Sheet title="Check a product link" close={props.close} width={500}>
      <ProductForm key={props.initial} {...props} />
    </Sheet>
  )
}

function PreviousFind({ match, open }: { match: LinkMatch; open: () => void }) {
  const { piece, status, priceCents, edited } = match
  const state = status
    ? { bought: 'Bought', wish: 'On your wishlist', skipped: 'Skipped' }[status]
    : 'Unsaved'
  const details = priceCents === undefined ? state : state + ' · ' + euro(priceCents)
  const action = status === 'bought' ? 'View purchase' : edited ? 'Resume edits' : 'Reopen check'
  return (
    <Tap
      label={[action, piece.name, details].join(', ')}
      on={open}
      style={[row, { gap: 12, backgroundColor: lilac, borderRadius: 18, padding: 12 }]}
    >
      <View style={{ width: 70, height: 86 }}>
        <Photo item={piece} shadow />
      </View>
      <View style={{ flex: 1, gap: 5 }}>
        <T f="m" size={14} color={muted}>
          {details}
        </T>
        <T f="s" size={17} lines={2}>
          {piece.name}
        </T>
        <View style={[row, { gap: 6 }]}>
          <T f="s" size={14} color={accent} style={{ flexShrink: 1 }}>
            {action}
          </T>
          <ArrowRight color={accent} size={16} />
        </View>
      </View>
    </Tap>
  )
}

// Keep the draft inside the sheet. Typing in a long link shouldn't repaint
// every outfit or change the current check before the shopper confirms.
function ProductForm({
  initial = '',
  words,
  guest,
  recent,
  entries,
  onResume,
  onSaved,
  onPhoto,
  onDescribe,
  onCheck,
}: LinkProps) {
  const { width, height } = useWindowDimensions()
  const tiny = width < 365
  const short = height < 510
  const [text, setText] = useState(initial)
  const [clue, setClue] = useState(words)
  const [focused, focus] = useState(false)
  const [separate, setSeparate] = useState(false)
  const url = productLink(text)
  const matches = useMemo(() => linkMatches(text, recent, entries), [text, recent, entries])
  const showPrevious = !!matches.length && !separate
  const hint = useMemo(() => url && productHint(url, clue), [url, clue])
  const ready = !!hint && !!hint.color && (!hint.approximate || !!hint.kind)
  const preview =
    hint &&
    describedPiece(hint.basic, hint.color ?? hint.basic.color, 'preview', hint.material, hint.kind)
  useSheetDismiss(separate ? () => setSeparate(false) : undefined)
  useUnsavedSheet(!!url && text !== initial && !matches.length, 'the product link you entered')

  function edit(value: string) {
    const pasted = pastedLink(value)
    setSeparate(false)
    setText(pasted?.words ? pasted.url : value)
    setClue(pasted?.words)
  }

  function next() {
    if (!url) return
    if (ready && hint.color) {
      const { basic, color, material, kind } = hint
      onCheck(describedPiece(basic, color, Crypto.randomUUID(), material, kind), url)
    } else onDescribe(url, clue)
  }

  return (
    <>
      <View style={{ gap: 10 }}>
        <T color={muted} size={15} style={{ lineHeight: 21 }}>
          {showPrevious
            ? 'You’ve checked this link before.'
            : 'Paste a store link. We look for details in the address without opening the site.'}
        </T>
        <View
          style={[
            row,
            {
              height: 50,
              gap: 10,
              paddingLeft: 14,
              paddingRight: 6,
              borderRadius: 14,
              borderColor: focused ? accent : line,
              borderWidth: 1,
            },
          ]}
        >
          <Link2 size={18} color={muted} />
          <TextInput
            value={text}
            onChangeText={edit}
            onFocus={() => focus(true)}
            onBlur={() => focus(false)}
            keyboardType="url"
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Product link"
            placeholder="https://…"
            placeholderTextColor={muted}
            style={{ flex: 1, minWidth: 0, height: 44, fontFamily: font.r, fontSize: 16, color: ink }}
          />
          {!!text && (
            <Round label="Clear product link" icon={X} size={36} glyph={18} plain on={() => edit('')} />
          )}
        </View>
        {!!text && !url && (
          <T color="#904530" size={14}>
            Enter a full link starting with https:// or http://.
          </T>
        )}
      </View>
      {showPrevious && (
        <View accessibilityLiveRegion="polite" style={{ gap: 10 }}>
          {matches.map((match) => (
            <PreviousFind
              key={match.piece.id}
              match={match}
              open={() => (match.saved ? onSaved(match.saved) : onResume(match.piece.id))}
            />
          ))}
          <Action secondary icon={Plus} label="Start a separate check" on={() => setSeparate(true)} />
        </View>
      )}
      {!showPrevious && !!url && (
        <View accessibilityLiveRegion="polite">
          {hint && preview ? (
            <View
              style={[
                row,
                {
                  gap: tiny ? 10 : 15,
                  backgroundColor: lilac,
                  borderRadius: 18,
                  padding: short || tiny ? 10 : 14,
                },
              ]}
            >
              <View style={{ width: short ? 65 : tiny ? 74 : 94, height: short ? 70 : tiny ? 92 : 110 }}>
                <Photo item={preview} shadow />
              </View>
              <View style={{ flex: 1, gap: 5 }}>
                <T f="m" size={13} color={muted}>
                  {hint.approximate || looksDifferent(hint.kind)
                    ? 'Closest shape'
                    : 'Suggested from the link'}
                </T>
                <T f="s" size={tiny ? 16 : 18}>
                  {hint.text}
                </T>
                <T size={13} color={muted} style={{ lineHeight: 18 }}>
                  {ready
                    ? 'Reference image'
                    : hint.approximate && !hint.kind
                      ? 'Confirm the item type.'
                      : 'Choose the color next.'}
                </T>
                {ready && (
                  <Tap
                    label="Describe linked item"
                    on={() => onDescribe(url, clue)}
                    style={[row, { gap: 6, minHeight: 38 }]}
                  >
                    <PencilLine color={accent} size={15} />
                    <T f="s" size={14} color={accent}>
                      Edit details
                    </T>
                  </Tap>
                )}
              </View>
            </View>
          ) : (
            <T size={14} color={muted} style={{ lineHeight: 21 }}>
              {guest
                ? 'This address doesn’t tell us what the item is. Describe it to continue.'
                : 'We couldn’t tell what’s in the link. Add a screenshot or describe the item.'}
            </T>
          )}
        </View>
      )}
      {!showPrevious && !guest && url && (
        <Tap
          label="Choose product screenshot"
          style={[row, center, { gap: 7, minHeight: 44 }]}
          on={() => onPhoto(url)}
        >
          <Upload color={accent} size={17} />
          <T size={15} f="s" color={accent}>
            Use a screenshot
          </T>
        </Tap>
      )}
      {!showPrevious && (
        <SheetFooter>
          <View style={{ gap: 10 }}>
            <Action
              disabled={!url}
              label={ready ? 'Check linked item' : 'Describe linked item'}
              caption={ready ? 'Check my closet' : hint ? 'Review details' : 'Describe item'}
              icon={ready || hint ? ArrowRight : PencilLine}
              style={{ flexDirection: ready || hint ? 'row-reverse' : 'row' }}
              on={next}
            />
            {!short && (
              <T color={muted} size={13} style={{ textAlign: 'center' }}>
                We keep the link if you save the find.
              </T>
            )}
          </View>
        </SheetFooter>
      )}
    </>
  )
}
