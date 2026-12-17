import React, { useMemo, useState } from 'react'
import { TextInput, View, useWindowDimensions } from 'react-native'
import { ArrowRight, Link2, PencilLine, Upload, X } from 'lucide-react-native'
import * as Crypto from 'expo-crypto'
import { productLink } from './journal'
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
  useUnsavedSheet,
} from './ui'

type LinkProps = {
  initial?: string
  guest: boolean
  onPhoto: (url: string) => void
  onDescribe: (url: string) => void
  onCheck: (piece: Piece, url: string) => void
  close: () => void
}

export function LinkFind(props: LinkProps) {
  return (
    <Sheet title="Check a product link" close={props.close} width={500}>
      <ProductForm {...props} />
    </Sheet>
  )
}

// Keep the draft inside the sheet. Typing in a long link shouldn't repaint
// every outfit or change the current check before the shopper confirms.
function ProductForm({ initial = '', guest, onPhoto, onDescribe, onCheck }: LinkProps) {
  const { width, height } = useWindowDimensions()
  const tiny = width < 365
  const short = height < 510
  const [text, setText] = useState(initial)
  const [focused, focus] = useState(false)
  const url = productLink(text)
  const hint = useMemo(() => url && productHint(url), [url])
  const ready = !!hint && !!hint.color && !hint.approximate
  const preview =
    hint && describedPiece(hint.basic, hint.color ?? hint.basic.color, 'preview', hint.material)
  useUnsavedSheet(!!url && text !== initial, 'the product link you entered')

  function next() {
    if (!url) return
    if (hint && hint.color && !hint.approximate) {
      onCheck(describedPiece(hint.basic, hint.color, Crypto.randomUUID(), hint.material), url)
    } else onDescribe(url)
  }

  return (
    <>
      <View style={{ gap: 10 }}>
        <T color={muted} size={15} style={{ lineHeight: 21 }}>
          Paste a store link. We look for details in the address without opening the site.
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
            onChangeText={setText}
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
            <Round
              label="Clear product link"
              icon={X}
              size={36}
              glyph={18}
              plain
              on={() => setText('')}
            />
          )}
        </View>
        {!!text && !url && (
          <T color="#904530" size={14}>
            Enter a full link starting with https:// or http://.
          </T>
        )}
      </View>
      {!!url && (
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
                  {hint.approximate ? 'Closest shape' : 'Suggested from the link'}
                </T>
                <T f="s" size={tiny ? 16 : 18}>
                  {hint.text}
                </T>
                <T size={13} color={muted} style={{ lineHeight: 18 }}>
                  {ready
                    ? 'Reference image'
                    : hint.approximate
                      ? 'Confirm the item type.'
                      : 'Choose the color next.'}
                </T>
                {ready && (
                  <Tap
                    label="Describe linked item"
                    on={() => onDescribe(url)}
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
      {!guest && url && (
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
    </>
  )
}
