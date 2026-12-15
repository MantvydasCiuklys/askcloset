import React from 'react'
import { View, useWindowDimensions } from 'react-native'
import { ArrowLeft, Camera, ChevronRight, Images } from 'lucide-react-native'
import { Action, Photo, T, Tap, accent, center, lilac, muted, row } from './ui'
import { freshData } from './stylist'

const pieces = freshData().items
function Layout({ scan = false, large = false }: { scan?: boolean; large?: boolean }) {
  const narrow = useWindowDimensions().width < 380
  const factor = large ? 1.95 : narrow ? 0.79 : 1
  const layout: [string, number, number, number, number, number][] = scan
    ? [
        ['jeans', 59, 7, 37, 77, 2],
        ['knit', 6, 10, 49, 42, -5],
        ['sneakers', 11, 58, 40, 22, 2],
      ]
    : [
        ['jeans', 51, 3, 44, 86, 13],
        ['tee', 0, 8, 66, 63, -12],
        ['sneakers', 16, 49, 68, 38, -8],
      ]
  return (
    <View style={{ width: factor * 101, height: factor * 90 }} pointerEvents="none">
      {layout.map(([id, x, y, w, h, angle]) => (
        <View
          key={id}
          style={{
            position: 'absolute',
            left: x * factor,
            top: y * factor,
            width: w * factor,
            height: h * factor,
            transform: [{ rotate: angle + 'deg' }],
          }}
        >
          <Photo item={pieces.find((p) => p.id === id)!} shadow />
        </View>
      ))}
    </View>
  )
}
type Props = { basics: () => void; scan: () => void; wide?: boolean }
export function WardrobeStart({ basics, scan, wide = false }: Props) {
  const { width: w } = useWindowDimensions()
  const side = wide && w >= 735
  return (
    <View style={{ flexDirection: side ? 'row' : 'column', gap: wide ? 14 : 12 }}>
      {[
        { title: 'Pick basics', hint: 'Tap what you own. No photos needed.', on: basics, bg: lilac },
        { title: 'Scan several pieces', hint: 'Add 2–6 items from one photo.', on: scan, bg: '#f6f1e9' },
      ].map(({ title, hint, on, bg }, i) => (
        <Tap
          key={title}
          label={title}
          on={on}
          style={[
            row,
            {
              backgroundColor: bg,
              borderRadius: 18,
              paddingVertical: 9,
              paddingHorizontal: w < 380 ? 10 : 15,
              gap: w < 380 ? 9 : 14,
            },
            side && { flex: 1 },
          ]}
        >
          <Layout scan={!!i} />
          <View style={{ flex: 1, gap: 5 }}>
            <T size={side ? 21 : 17} f="s">
              {title}
            </T>
            <T color={muted} size={side ? 15 : 14} style={{ lineHeight: 20 }}>
              {hint}
            </T>
          </View>
          <ChevronRight size={18} color={muted} />
        </Tap>
      ))}
    </View>
  )
}

export function ScanStart({ pick, back }: { pick: (camera: boolean) => void; back: () => void }) {
  return (
    <>
      <Tap label="Back to add item" on={back} style={[row, { gap: 6, minHeight: 32 }]}>
        <ArrowLeft size={16} color={accent} />
        <T f="m" size={14} color={accent}>
          All ways to add
        </T>
      </Tap>
      <View style={[center, { padding: 11, backgroundColor: '#f6f1e9', borderRadius: 18 }]}>
        <Layout scan large />
      </View>
      <View style={{ gap: 7 }}>
        <T size={20} f="s">
          One photo, several pieces
        </T>
        <T color={muted} style={{ lineHeight: 22 }}>
          Lay 2–6 items flat on a plain, contrasting surface. Leave a gap between pieces and keep pairs
          of shoes together.
        </T>
        <T color={muted} style={{ lineHeight: 22 }}>
          Take the photo from above. You can review each piece before saving.
        </T>
      </View>
      <View style={{ gap: 10 }}>
        <Action icon={Camera} label="Take group photo" on={() => pick(true)} />
        <Action icon={Images} secondary label="Choose group photo" on={() => pick(false)} />
      </View>
    </>
  )
}
