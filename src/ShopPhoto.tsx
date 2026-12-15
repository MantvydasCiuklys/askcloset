import React from 'react'
import { View, useWindowDimensions, Image } from 'react-native'
import { ChevronRight, Crop, Layers, Pencil, X, ScanLine } from 'lucide-react-native'
import type { Capture } from './capture'
import { canCrop } from './capture'
import { basicColors } from './basicColors'
import type { Piece } from './stylist'
import { ScanMap } from './ScanMap'
import {
  Photo,
  T,
  Tap,
  Sheet,
  Action,
  Round,
  accent,
  ink,
  muted,
  tile,
  lilac,
  row,
  spread,
  center,
  line,
} from './ui'

type ChooseProps = {
  source: Capture
  choices: Capture[]
  select: (shot: Capture) => void
  crop: () => void
  close: () => void
}
export function ChooseGarment({ source, choices, select, crop, close }: ChooseProps) {
  const { width: w } = useWindowDimensions()
  const columns = choices.length === 2 || w < 360 ? 2 : 3
  return (
    <Sheet title="Which piece are you eyeing?" close={close} width={520}>
      <View style={{ gap: 9 }}>
        <ScanMap
          source={source}
          photos={choices.map((capture) => ({ capture, included: true }))}
          select={(index) => select(choices[index])}
          markerLabel="Check piece"
        />
        <T color={muted} size={14} style={{ textAlign: 'center' }}>
          Tap a number or a piece to check your wardrobe.
        </T>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5, rowGap: 13 }}>
        {choices.map((shot, i) => (
          <Tap
            key={shot.piece.id}
            on={() => select(shot)}
            label={'Check ' + shot.piece.name}
            style={{ width: columns === 3 ? '33.333%' : '50%', paddingHorizontal: 5, gap: 6 }}
          >
            <View
              style={[
                center,
                { height: w < 370 ? 102 : 129, borderRadius: 15, backgroundColor: tile, padding: 12 },
              ]}
            >
              <Photo item={shot.piece} shadow />
              <View
                style={[
                  center,
                  {
                    position: 'absolute',
                    top: 7,
                    left: 7,
                    width: 23,
                    height: 23,
                    backgroundColor: accent,
                    borderRadius: 13,
                  },
                ]}
              >
                <T f="s" size={12} color="white">
                  {i + 1}
                </T>
              </View>
            </View>
            <T size={14} f="s" lines={2}>
              {shot.piece.name}
            </T>
          </Tap>
        ))}
      </View>
      <Action secondary label="Crop another piece" icon={Crop} on={crop} />
    </Sheet>
  )
}

export function CheckedPhoto({
  shot,
  saved,
  inspect,
  edit,
  discard,
}: {
  shot: Capture
  saved: boolean
  inspect: () => void
  edit: (crop?: boolean) => void
  discard: () => void
}) {
  const { width: w } = useWindowDimensions()
  const tiny = w < 380
  const p = shot.piece
  const size = tiny ? 32 : 37
  const tone =
    basicColors[p.color] ??
    (
      {
        Charcoal: '#4c4a4b',
        Gold: '#c89331',
        Tan: '#bd8657',
        Orange: '#e67748',
        Mint: '#9ccbae',
        Lavender: '#bea9da',
      } as Record<string, string>
    )[p.color]
  return (
    <View style={[row, { gap: tiny ? 5 : 8, flexShrink: 1, flexGrow: w < 920 ? 1 : 0 }]}>
      <Tap
        label="View checked photo"
        on={inspect}
        style={[row, { gap: 10, flexShrink: 1, flexGrow: w < 920 ? 1 : 0 }]}
      >
        <View
          style={[
            center,
            {
              width: tiny ? 46 : 57,
              height: tiny ? 52 : 60,
              borderRadius: 13,
              backgroundColor: tile,
              padding: 5,
            },
          ]}
        >
          <Photo item={p} />
        </View>
        <View style={{ gap: 3, flexShrink: 1, marginRight: w < 640 ? 0 : 8 }}>
          <View style={[row, { gap: 5 }]}>
            <ScanLine color={accent} size={14} />
            <T f="s" size={12} color={accent}>
              {saved ? 'Wishlist item' : 'Your photo'}
            </T>
          </View>
          <T f="s" lines={1} size={tiny ? 14 : 16}>
            {p.name}
          </T>
          <View style={[row, { gap: 5 }]}>
            {!!tone && (
              <View
                style={{
                  width: 11,
                  height: 11,
                  borderRadius: 6,
                  backgroundColor: tone,
                  borderWidth: 1,
                  borderColor: '#24172c26',
                }}
              />
            )}
            <T lines={1} size={tiny ? 12 : 13} color={muted} style={{ flexShrink: 1 }}>
              {(w < 430 ? [p.style, p.category] : [p.color, p.style, p.category])
                .filter(Boolean)
                .join(' · ')}
            </T>
          </View>
        </View>
      </Tap>
      {canCrop(shot) && (
        <Round label="Crop store photo" size={size} glyph={16} icon={Crop} on={() => edit(true)} />
      )}
      <Round label="Edit detected details" size={size} glyph={16} icon={Pencil} on={() => edit()} />
      <Round label="Discard check" size={size} glyph={17} icon={X} on={discard} />
    </View>
  )
}

type QuickProps = {
  similar: number
  pairs: number
  looks: number
  hasCategory: boolean
  show: (part: 'pairs' | 'similar' | 'breakdown') => void
  scope: React.ReactNode
  choose?: () => void
}
export function QuickMatches({ similar, pairs, looks, hasCategory, show, scope, choose }: QuickProps) {
  const { width: w } = useWindowDimensions()
  const small = w < 640
  const stats = [
    {
      count: hasCategory ? similar : undefined,
      title: 'Similar',
      action: 'similar',
      label: 'Review similar pieces',
    },
    { count: pairs, title: 'Pairings', action: 'pairs', label: 'Review matching pieces' },
    {
      count: looks,
      title: looks === 1 ? 'Look' : 'Looks',
      action: 'breakdown',
      label: 'Review complete outfits',
    },
  ] as const
  return (
    <View style={{ gap: small ? 4 : 8, marginBottom: small ? 13 : 18 }}>
      <View style={[spread, { flexWrap: 'wrap', gap: 6 }]}>
        {choose ? (
          <Tap
            label="Pick another piece from this photo"
            on={choose}
            style={[row, { gap: 5, minHeight: 36 }]}
          >
            <Layers color={accent} size={16} />
            <T size={small ? 13 : 14} color={accent} f="s">
              Other pieces
            </T>
          </Tap>
        ) : (
          <T size={small ? 13 : 15} f="s">
            Wardrobe check
          </T>
        )}
        {scope}
      </View>
      <View style={[row, { borderRadius: 15, backgroundColor: '#f6f3fc', paddingVertical: 6 }]}>
        {stats.map(({ count, title, action, label }, i) => {
          const active = !!count || action === 'breakdown'
          const content = (
            <>
              <T color={count ? accent : muted} f="s" size={small ? 17 : 20}>
                {count ?? '—'}
              </T>
              <T color={ink} f="m" size={small ? 12 : 15}>
                {title}
              </T>
              {active && w >= 380 && <ChevronRight color={accent} size={small ? 13 : 16} />}
            </>
          )
          const style = [
            row,
            center,
            {
              flex: 1,
              minHeight: small ? 36 : 42,
              gap: w < 380 ? 4 : 7,
              borderLeftWidth: i ? 1 : 0,
              borderColor: '#e2daee',
            },
          ]
          return active ? (
            <Tap key={action} label={label} on={() => show(action)} style={style}>
              {content}
            </Tap>
          ) : (
            <View key={action} style={style}>
              {content}
            </View>
          )
        })}
      </View>
    </View>
  )
}

export function PhotoDetail({ shot, candidate }: { shot?: Capture; candidate: Piece }) {
  const before =
    shot?.original.startsWith('data:') && shot.original !== candidate.photo ? shot.original : undefined
  return (
    <View style={{ gap: 14 }}>
      <View style={[row, { gap: 9 }]}>
        {before && (
          <View style={{ flex: 1, gap: 6 }}>
            <Image
              source={{ uri: before }}
              accessibilityLabel="Original store photo"
              resizeMode="contain"
              style={{ height: 210, borderRadius: 15, backgroundColor: tile }}
            />
            <T f="m" color={muted} size={13}>
              Original
            </T>
          </View>
        )}
        <View style={{ flex: 1, gap: 6 }}>
          <View style={{ height: 210, backgroundColor: lilac, padding: 10, borderRadius: 15 }}>
            <Photo item={candidate} shadow />
          </View>
          {before && (
            <T f="m" color={accent} size={13}>
              Selected piece
            </T>
          )}
        </View>
      </View>
      <View style={{ gap: 9 }}>
        {[
          ['Category', candidate.category],
          ['Color', candidate.color],
          ['Style', candidate.style],
          ['Fabric estimate', candidate.material],
        ]
          .filter(([, v]) => v)
          .map(([label, value]) => (
            <View
              key={label}
              style={[spread, { gap: 12, paddingTop: 9, borderTopWidth: 1, borderColor: line }]}
            >
              <T color={muted} size={14}>
                {label}
              </T>
              <T f="m" style={{ flexShrink: 1 }}>
                {value}
              </T>
            </View>
          ))}
        {shot && (
          <T color={muted} size={13} style={{ lineHeight: 19 }}>
            These details are estimates. Check the garment label to confirm the fabric.
          </T>
        )}
      </View>
    </View>
  )
}
