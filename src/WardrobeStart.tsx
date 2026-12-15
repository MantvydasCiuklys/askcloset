import React from 'react'
import { View, useWindowDimensions } from 'react-native'
import { ArrowLeft, Camera, ChevronRight, Images, ShieldCheck } from 'lucide-react-native'
import { Action, Photo, T, Tap, accent, center, lilac, muted, row, SheetFooter } from './ui'
import { freshData } from './stylist'

const pieces = freshData().items
type LayoutName = 'flat' | 'outfit' | 'basics'
type Placement = [string, number, number, number, number, number]
const placements: Record<LayoutName, Placement[]> = {
  outfit: [
    ['knit', 28, 2, 45, 37, 0],
    ['jeans', 32, 32, 37, 46, 0],
    ['blackbag', 60, 32, 22, 21, 8],
    ['sneakers', 37, 77, 29, 13, 0],
  ],
  flat: [
    ['pants', 58, 7, 37, 77, 2],
    ['butter', 6, 10, 49, 42, -5],
    ['loafers', 11, 58, 40, 22, 2],
  ],
  basics: [
    ['jeans', 51, 3, 44, 86, 13],
    ['tee', 0, 8, 66, 63, -12],
    ['sneakers', 16, 49, 68, 38, -8],
  ],
}

function Layout({ name, large = false }: { name: LayoutName; large?: boolean }) {
  const { width, height } = useWindowDimensions()
  const factor = large ? (height < 710 ? 1.34 : 1.88) : width < 380 ? 0.7 : 0.84
  return (
    <View style={{ width: factor * 101, height: factor * 90 }} pointerEvents="none">
      {placements[name].map(([id, x, y, w, h, angle], index) => (
        <View
          key={id}
          style={{
            position: 'absolute',
            left: x * factor,
            top: y * factor,
            width: w * factor,
            height: h * factor,
            zIndex: name === 'outfit' && id === 'knit' ? 1 : 0,
            transform: [{ rotate: angle + 'deg' }],
          }}
        >
          <Photo item={pieces.find((p) => p.id === id)!} shadow />
          {large && (
            <View
              style={[
                center,
                {
                  position: 'absolute',
                  top: 0,
                  left: -9,
                  width: 23,
                  height: 23,
                  borderRadius: 13,
                  backgroundColor: accent,
                  borderWidth: 1.5,
                  borderColor: 'white',
                  transform: [{ rotate: -angle + 'deg' }],
                },
              ]}
            >
              <T f="s" size={12} color="white">
                {index + 1}
              </T>
            </View>
          )}
        </View>
      ))}
    </View>
  )
}

type Props = { basics: () => void; scan: () => void; outfit?: () => void; wide?: boolean }
export function WardrobeStart({ basics, scan, outfit, wide = false }: Props) {
  const { width: w } = useWindowDimensions()
  const side = wide && w >= (outfit ? 1020 : 735)
  const choices = [
    {
      name: 'outfit',
      title: 'Outfit photo',
      hint: 'Pick pieces from a photo of you.',
      on: outfit,
      bg: lilac,
    },
    {
      name: 'flat',
      title: 'Scan several pieces',
      hint: 'Lay out 2–6 items in one photo.',
      on: scan,
      bg: '#f6f1e9',
    },
    {
      name: 'basics',
      title: 'Pick basics',
      hint: 'Tap what you own. No photos needed.',
      on: basics,
      bg: '#eff3f2',
    },
  ] as const
  return (
    <View style={{ flexDirection: side ? 'row' : 'column', gap: wide ? 13 : 10 }}>
      {choices.map(
        ({ name, title, hint, on, bg }) =>
          on && (
            <Tap
              key={title}
              label={title}
              on={on}
              style={[
                row,
                {
                  backgroundColor: bg,
                  borderRadius: 18,
                  paddingVertical: wide ? 10 : 8,
                  paddingHorizontal: w < 380 ? 10 : 14,
                  gap: w < 380 ? 9 : 12,
                },
                side && { flex: 1 },
              ]}
            >
              <Layout name={name} />
              <View style={{ flex: 1, gap: 4 }}>
                <T size={side && w >= 1170 ? 20 : w < 370 ? 15 : 17} f="s">
                  {title}
                </T>
                <T color={muted} size={side ? 15 : 14} style={{ lineHeight: 19 }}>
                  {hint}
                </T>
              </View>
              <ChevronRight size={18} color={muted} />
            </Tap>
          ),
      )}
    </View>
  )
}

export function ScanStart({
  pick,
  back,
  mode,
}: {
  pick: (camera: boolean) => void
  back: () => void
  mode: 'outfit' | 'flat'
}) {
  const outfit = mode === 'outfit'
  return (
    <>
      <Tap label="Back to add item" on={back} style={[row, { gap: 6, minHeight: 32 }]}>
        <ArrowLeft size={16} color={accent} />
        <T f="m" size={14} color={accent}>
          All ways to add
        </T>
      </Tap>
      <View
        style={[center, { padding: 11, backgroundColor: outfit ? lilac : '#f6f1e9', borderRadius: 18 }]}
      >
        <Layout name={mode} large />
      </View>
      <View style={{ gap: 7 }}>
        <T size={20} f="s">
          {outfit ? 'Scan your outfit' : 'One photo, several pieces'}
        </T>
        <T color={muted} style={{ lineHeight: 21 }}>
          {outfit
            ? 'Use a well-lit photo of one person. Show each piece clearly, including shoes. Hidden layers may need a separate photo.'
            : 'Lay 2–6 items on a plain, contrasting surface. Leave a gap between pieces, keep pairs of shoes together and shoot from above.'}
        </T>
      </View>
      <View style={[row, { gap: 9, alignItems: 'flex-start' }]}>
        <ShieldCheck color={accent} size={19} />
        <T size={14} color={muted} style={{ lineHeight: 20, flex: 1 }}>
          {outfit
            ? 'Crop out faces before choosing a photo. The full photo goes to the server for analysis. Review the cutouts and save only what you want.'
            : 'Review each cutout before saving. Crop any missed pieces from the same photo.'}
        </T>
      </View>
      <SheetFooter>
        <View style={{ gap: 10 }}>
          <Action
            icon={Camera}
            label={outfit ? 'Take outfit photo' : 'Take group photo'}
            on={() => pick(true)}
          />
          <Action
            icon={Images}
            secondary
            label={outfit ? 'Choose outfit photo' : 'Choose group photo'}
            on={() => pick(false)}
          />
        </View>
      </SheetFooter>
    </>
  )
}
