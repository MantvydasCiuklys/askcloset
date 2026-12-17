import React, { useState } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { ArrowRight, Check, Plus, SlidersHorizontal } from 'lucide-react-native'
import * as Crypto from 'expo-crypto'
import { basicPiece, collectBasics, type BasicChoice } from './basics'
import { starterPieces } from './closetGuide'
import type { Piece, Style } from './stylist'
import { Collage } from './Outfit'
import { Action, Photo, T, Tap, accent, center, ink, lilac, line, muted, paper, row, spread } from './ui'

type Props = {
  candidate: Piece
  style: Style
  saveFind?: React.ReactNode
  more: (selection: BasicChoice[]) => void
  save: (pieces: Piece[]) => void
}

// New shoppers can try three pieces alongside a find before they decide
// whether to put any of them in their wardrobe. No ownership is inferred.
export function FirstCheck({ candidate, style, more, save, saveFind }: Props) {
  const { width, height, fontScale } = useWindowDimensions()
  const tiny = width < 365
  const compact = width < 660 || height < 500
  const short = height < 500
  const across = short && width >= 545
  const smallLandscape = across && height < 355
  const shortPhone = width < 500 && height < 635
  const [picked, setPicked] = useState<string[]>([])
  const options = starterPieces(candidate, style === 'Any style' ? candidate.style : style)
  const choices = options.filter((p) => picked.includes(p.template))
  const n = choices.length
  const preview = [
    candidate,
    ...(n ? choices : options).map((p) => basicPiece(p.template, p.color, 'preview-' + p.template)),
  ]
  const gap = tiny ? 7 : compact ? 10 : 18
  function select(template: string) {
    setPicked((current) =>
      current.includes(template) ? current.filter((t) => t !== template) : [...current, template],
    )
  }
  function apply() {
    if (!n) return
    save(collectBasics(choices, [], () => Crypto.randomUUID()))
  }
  const heading = (
    <View style={[spread, { gap: 8, flexWrap: 'wrap' }]}>
      <T heading f="h" size={smallLandscape ? 20 : tiny || short ? 23 : compact ? 27 : 36}>
        Which do you own?
      </T>
      {saveFind}
      {!compact && !saveFind && width >= 1180 && (
        <T color={muted} size={15}>
          Select pieces to preview them with your find.
        </T>
      )}
    </View>
  )
  const outfit = (
    <View
      style={{
        flex: across ? 0.63 : tiny ? 0.88 : 1,
        backgroundColor: lilac,
        borderRadius: compact ? 16 : 22,
        paddingVertical: across ? 5 : compact ? 10 : 17,
        alignItems: 'center',
      }}
    >
      <View
        style={[
          row,
          center,
          {
            paddingHorizontal: tiny ? 8 : 12,
            paddingVertical: 6,
            backgroundColor: paper,
            borderRadius: 18,
            maxWidth: '94%',
          },
        ]}
      >
        <T size={tiny ? 11.5 : compact ? 12 : 14} f="m" color={ink} style={{ textAlign: 'center' }}>
          {n ? 'With your picks' : 'Example outfit'}
        </T>
      </View>
      <Collage
        items={preview}
        portrait={compact && !across}
        style={{
          width: '100%',
          flex: 1,
          minHeight: smallLandscape ? 88 : short ? 100 : compact ? 119 : 196,
          backgroundColor: lilac,
        }}
      />
    </View>
  )
  const picker = (
    <View
      style={{
        flex: across ? undefined : 1,
        flexDirection: across ? 'row' : 'column',
        gap: tiny || short ? 6 : 9,
      }}
    >
      {options.map((b) => {
        const piece = basicPiece(b.template, b.color, 'choice-' + b.template)
        const selected = picked.includes(b.template)
        const Icon = selected ? Check : Plus
        const stacked = tiny || fontScale > 1.15
        return (
          <Tap
            key={b.template}
            label={'I own ' + piece.name}
            selected={selected}
            on={() => select(b.template)}
            style={[
              row,
              {
                flexDirection: across ? 'column' : 'row',
                flexBasis: across ? 0 : undefined,
                gap: across ? 3 : tiny ? 5 : compact ? 8 : 16,
                borderWidth: 1,
                borderRadius: compact ? 13 : 18,
                borderColor: selected ? accent : line,
                backgroundColor: selected ? '#f8f4ff' : paper,
                flexGrow: 1,
                paddingHorizontal: tiny ? 6 : compact ? 9 : 16,
                paddingVertical: short ? 4 : compact ? 6 : 10,
              },
            ]}
          >
            <View
              style={{
                width: across ? 52 : tiny ? 32 : compact ? 39 : 73,
                height: smallLandscape
                  ? 34
                  : short
                    ? 41
                    : shortPhone
                      ? 38
                      : tiny
                        ? 44
                        : compact
                          ? 51
                          : 76,
              }}
            >
              <Photo item={piece} shadow />
            </View>
            <View
              style={{
                flex: across ? undefined : 1,
                alignItems: across ? 'center' : undefined,
                gap: across ? 0 : 2,
              }}
            >
              <T f="s" size={tiny || across ? 12.5 : compact ? 13.5 : 17}>
                {b.label}
              </T>
              <T color={muted} size={stacked || across ? 12 : compact ? 12.5 : 15}>
                {b.color}
              </T>
            </View>
            <View
              style={[
                center,
                {
                  ...(across && { position: 'absolute' as const, top: 3, right: 3 }),
                  backgroundColor: selected ? accent : lilac,
                  width: across ? 17 : tiny ? 20 : compact ? 24 : 32,
                  height: across ? 17 : tiny ? 20 : compact ? 24 : 32,
                  borderRadius: 20,
                },
              ]}
            >
              <Icon
                color={selected ? paper : accent}
                size={across ? 12 : tiny ? 14 : compact ? 16 : 20}
              />
            </View>
          </Tap>
        )
      })}
    </View>
  )
  const actions = (
    <View style={[row, { gap }]}>
      <Action
        label="Pick basics"
        caption={n ? (tiny ? 'More' : 'More basics') : 'More pieces & colors'}
        secondary
        icon={SlidersHorizontal}
        on={() => more(choices)}
        style={{
          flex: 1,
          height: across ? 41 : 46,
          paddingHorizontal: compact ? 6 : 17,
          gap: 6,
        }}
      />

      {!!n && (
        <Action
          label={'Add ' + n + ' and check'}
          caption={'Add ' + n + ' & check'}
          icon={tiny ? undefined : ArrowRight}
          on={apply}
          style={{
            flex: 1,
            height: across ? 41 : 46,
            paddingHorizontal: compact ? 6 : 17,
            gap: 6,
            flexDirection: 'row-reverse',
          }}
        />
      )}
    </View>
  )
  if (across)
    return (
      <View style={[row, { gap: 14, alignItems: 'stretch' }]}>
        {outfit}
        <View style={{ flex: 1, gap: smallLandscape ? 4 : 8 }}>
          {heading}
          {picker}
          {actions}
        </View>
      </View>
    )
  if (!compact)
    return (
      <View style={[row, { gap: 24, alignItems: 'stretch' }]}>
        {outfit}
        <View style={{ flex: 1, gap: 16 }}>
          {heading}
          {picker}
          {actions}
        </View>
      </View>
    )
  return (
    <View style={{ gap: shortPhone ? 7 : 13 }}>
      {heading}
      <View style={[row, { gap, alignItems: 'stretch' }]}>
        {outfit}
        {picker}
      </View>
      {actions}
    </View>
  )
}
