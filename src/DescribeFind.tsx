import React, { useState } from 'react'
import { Platform, TextInput, View, useWindowDimensions } from 'react-native'
import * as Crypto from 'expo-crypto'
import { ArrowRight, Camera, Check, ChevronDown, ChevronUp, Search, X } from 'lucide-react-native'
import { basicCatalog, type Basic } from './basics.ts'
import { basicColors } from './basicColors.ts'
import {
  describeFind,
  describedPiece,
  describedPrice,
  setFindColor,
  withoutPicture,
} from './describeFind.ts'
import { looksDifferent } from './kinds'
import { productHint } from './productHint'
import { euroCents } from './journal.ts'
import type { Piece } from './stylist'
import {
  Action,
  Photo,
  Round,
  Sheet,
  SheetFooter,
  useUnsavedSheet,
  Tap,
  T,
  accent,
  center,
  font,
  ink,
  lilac,
  line,
  muted,
  paper,
  row,
  spread,
  tile,
} from './ui'

type Props = {
  initial?: Piece
  productUrl?: string
  productWords?: string
  initialPrice?: number
  onCheck: (piece: Piece, priceCents?: number) => void
  // Asks a guest to sign in first.
  guest: boolean
  onPhoto: () => void
  close: () => void
}

const palette = Object.keys(basicColors)
const field = {
  ...row,
  height: 50,
  gap: 8,
  paddingHorizontal: 13,
  borderRadius: 14,
  borderColor: line,
  borderWidth: 1,
}
const input = {
  flex: 1,
  minWidth: 0,
  height: 44,
  fontFamily: font.r,
  fontSize: 16,
  color: ink,
  ...(Platform.OS === 'web' && { outlineStyle: 'solid' as const, outlineColor: 'transparent' }),
}

function phrase(basic?: Basic, color?: string, material?: string, kind?: string) {
  const name = kind ?? (basic?.label === 'T-shirt' ? basic.label : basic?.label.toLowerCase())
  const value = [color, material?.toLowerCase(), name].filter(Boolean).join(' ')
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function Expand({ text, open, on }: { text: string; open: boolean; on: () => void }) {
  const Icon = open ? ChevronUp : ChevronDown
  return (
    <Tap label={text} on={on} style={[row, { gap: 3, minHeight: 40 }]}>
      <T size={14} color={accent} f="s">
        {text}
      </T>
      <Icon color={accent} size={16} />
    </Tap>
  )
}

export function DescribeFind(props: Props) {
  const title = props.initial
    ? 'Edit your find'
    : props.productUrl
      ? 'Review linked item'
      : 'Describe your find'
  return (
    <Sheet title={title} close={props.close} width={510}>
      <DescriptionForm {...props} />
    </Sheet>
  )
}

function DescriptionForm({
  initial,
  productUrl,
  productWords,
  initialPrice,
  onCheck,
  guest,
  onPhoto,
}: Props) {
  const { width } = useWindowDimensions()
  const tiny = width < 375
  const [originalText] = useState(() => {
    const source = basicCatalog.find((b) => b.template === initial?.template)
    if (source) {
      const named = describeFind(initial?.name ?? '', source.category)
      const kind = named.basic === source ? named.kind : undefined
      return phrase(source, initial?.color, initial?.material, kind)
    }
    if (productUrl) {
      const hint = productHint(productUrl, productWords)
      if (hint?.approximate && !hint.kind) return phrase(undefined, hint.color, hint.material)
      return hint?.text ?? ''
    }
    return initial?.name ?? ''
  })
  const originalPrice = initialPrice === undefined ? '' : (initialPrice / 100).toFixed(2)
  const [text, setText] = useState(originalText)
  const [price, setPrice] = useState(originalPrice)
  // Whether the price comes from the description. Typing one in its field settles it.
  const [priceInText, followText] = useState(false)
  useUnsavedSheet(
    text.trim() !== originalText || price.trim() !== originalPrice,
    'your unsaved item details',
  )
  const [focus, setFocus] = useState<'item' | 'price'>()
  const [more, showMore] = useState(false)
  const [allColors, showColors] = useState(false)
  const { basic, approximate, kind, color, material } = describeFind(text)
  // Without the shopper's own word for it, a similar shape is only a guess.
  const guess = approximate && !kind
  const other = basic ? undefined : withoutPicture(text)
  const cents = euroCents(price)
  const invalid = !!price.trim() && cents === undefined
  const selected = basic && !more
  const colors = allColors ? palette : palette.slice(0, 16)
  if (color && !colors.includes(color)) colors[colors.length - 1] = color
  const preview = basic && describedPiece(basic, color ?? basic.color, 'preview', material, kind)
  const canCheck = !!(basic && color && !guess && !invalid)
  const action = guess
    ? 'Confirm type'
    : !basic
      ? 'Pick a type'
      : !color
        ? 'Pick a color'
        : tiny
          ? 'Check closet'
          : 'Check my closet'

  function check() {
    if (!basic || !color || !canCheck) return
    onCheck(describedPiece(basic, color, initial?.id ?? Crypto.randomUUID(), material, kind), cents)
  }

  function choose(item: Basic) {
    setText(phrase(item, color, material))
    followText(false)
    showMore(false)
  }

  return (
    <>
      <View style={[field, { paddingRight: 8 }, focus === 'item' && { borderColor: accent }]}>
        <Search size={19} color={muted} />
        <TextInput
          accessibilityLabel="Describe the item"
          onFocus={() => setFocus('item')}
          onBlur={() => setFocus(undefined)}
          value={text}
          placeholder={tiny ? 'Try “navy blazer”' : 'Navy blazer or red wool sweater'}
          placeholderTextColor={muted}
          style={input}
          maxLength={100}
          onChangeText={(value) => {
            setText(value)
            showMore(false)
            const found = describedPrice(value)
            if (priceInText || (found && price === originalPrice)) {
              setPrice(found ?? originalPrice)
              followText(!!found)
            }
          }}
          returnKeyType="done"
          onSubmitEditing={check}
        />
        {!!text && (
          <Round icon={X} size={38} glyph={16} plain label="Clear description" on={() => setText('')} />
        )}
      </View>
      {!!other && (
        <View
          accessibilityLiveRegion="polite"
          style={{ gap: 12, padding: 14, borderRadius: 18, backgroundColor: lilac }}
        >
          <T size={15} style={{ lineHeight: 21 }}>
            We don’t have an illustration of {other} yet. A photo works for any piece.
          </T>
          <Action label={guest ? 'Sign in for photos' : 'Use a photo'} icon={Camera} on={onPhoto} />
        </View>
      )}
      <View style={{ gap: 6 }}>
        <View style={spread}>
          <T f="s">
            {selected
              ? approximate || looksDifferent(kind)
                ? 'Closest shape'
                : 'Reference image'
              : other
                ? 'Or pick a type'
                : 'Pick a type'}
          </T>
          <Expand
            text={
              more ? 'Show less' : selected ? 'Change type' : 'All ' + basicCatalog.length + ' types'
            }
            open={more}
            on={() => showMore(!more)}
          />
        </View>
        {selected && preview ? (
          <View style={[row, { padding: 14, borderRadius: 18, backgroundColor: tile, gap: 16 }]}>
            <View style={{ height: tiny ? 115 : 142, width: '39%' }}>
              <Photo item={preview} shadow />
            </View>
            <View style={{ flex: 1, gap: 7 }}>
              <T f="s" size={tiny ? 17 : 19}>
                {color
                  ? preview.name
                  : kind
                    ? phrase(undefined, undefined, undefined, kind)
                    : basic.label}
              </T>
              <T color={muted} size={14}>
                {[basic.category, preview.material].filter(Boolean).join(' · ')}
              </T>
              {guess ? (
                <Action
                  label={'Use ' + basic.label}
                  secondary
                  on={() => choose(basic)}
                  style={{ paddingHorizontal: 6, height: 42 }}
                />
              ) : (
                <T size={13} color={muted} style={{ lineHeight: 18 }}>
                  {color
                    ? 'We’ll check these details against your wardrobe.'
                    : 'Choose a color to match the item.'}
                </T>
              )}
            </View>
          </View>
        ) : other && !more ? null : (
          <View style={[row, { flexWrap: 'wrap', rowGap: 10, marginHorizontal: -4 }]}>
            {basicCatalog.slice(0, more ? basicCatalog.length : 8).map((b) => (
              <Tap
                key={b.template}
                label={'Type: ' + b.label}
                selected={b === basic}
                on={() => choose(b)}
                style={{ width: '25%', paddingHorizontal: 4, gap: 5 }}
              >
                <View
                  style={{
                    height: tiny ? 54 : 62,
                    padding: 6,
                    borderRadius: 12,
                    backgroundColor: b === basic ? lilac : tile,
                  }}
                >
                  <Photo item={describedPiece(b, color ?? b.color, 'preview')} />
                </View>
                <T f="m" size={tiny ? 12 : 13} style={{ textAlign: 'center' }}>
                  {b.label}
                </T>
              </Tap>
            ))}
          </View>
        )}
      </View>
      {(!other || more) && (
        <View style={{ gap: 5 }}>
          <View style={spread}>
            <T f="s">{color ? 'Color · ' + color : 'Choose a color'}</T>
            <Expand
              text={allColors ? 'Fewer colors' : 'More colors'}
              open={allColors}
              on={() => showColors(!allColors)}
            />
          </View>
          <View style={[row, { flexWrap: 'wrap', marginHorizontal: -3 }]}>
            {colors.map((shade) => (
              <Tap
                key={shade}
                label={'Color: ' + shade}
                selected={shade === color}
                on={() => setText(setFindColor(text, shade))}
                style={[center, { width: '12.5%', minHeight: 42 }]}
              >
                <View
                  style={[
                    center,
                    {
                      padding: 2,
                      borderWidth: 2,
                      borderRadius: 24,
                      borderColor: shade === color ? accent : 'transparent',
                    },
                  ]}
                >
                  <View
                    style={{
                      width: tiny ? 24 : 28,
                      height: tiny ? 24 : 28,
                      borderRadius: 16,
                      backgroundColor: basicColors[shade],
                      borderWidth: 1,
                      borderColor: '#281f3122',
                    }}
                  />
                  {shade === color && (
                    <View
                      style={[
                        center,
                        {
                          position: 'absolute',
                          right: -3,
                          top: -3,
                          width: 15,
                          height: 15,
                          backgroundColor: accent,
                          borderRadius: 10,
                        },
                      ]}
                    >
                      <Check size={11} color={paper} strokeWidth={3} />
                    </View>
                  )}
                </View>
              </Tap>
            ))}
          </View>
        </View>
      )}
      <SheetFooter>
        <View style={{ gap: 8 }}>
          {invalid && (
            <T size={13} color="#a13737">
              Enter a price like 49 or 49,95.
            </T>
          )}
          <View style={[row, { gap: 10 }]}>
            <View
              style={[
                field,
                { width: 110, gap: 5, paddingHorizontal: 10 },
                focus === 'price' && { borderColor: accent },
              ]}
            >
              <T color={muted} f="m" size={16}>
                €
              </T>
              <TextInput
                accessibilityLabel="Price (€)"
                onFocus={() => setFocus('price')}
                onBlur={() => setFocus(undefined)}
                placeholder="Optional"
                placeholderTextColor={muted}
                value={price}
                onChangeText={(value) => {
                  setPrice(value)
                  followText(false)
                }}
                keyboardType="decimal-pad"
                maxLength={12}
                style={input}
                onSubmitEditing={check}
              />
            </View>
            <Action
              label={action}
              on={check}
              disabled={!canCheck}
              icon={canCheck ? ArrowRight : undefined}
              style={{ flex: 1, flexDirection: 'row-reverse', paddingHorizontal: 9 }}
            />
          </View>
        </View>
      </SheetFooter>
    </>
  )
}
