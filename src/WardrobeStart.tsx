import React from 'react'
import { Platform, View, useWindowDimensions } from 'react-native'
import {
  ArrowLeft,
  Camera,
  ChevronRight,
  Images,
  LayoutGrid,
  ListPlus,
  ShieldCheck,
} from 'lucide-react-native'
import { Action, Photo, T, Tap, accent, center, lilac, muted, row, SheetFooter } from './ui'
import { freshData } from './stylist'

const pieces = freshData().items
type LayoutName = 'flat' | 'outfit' | 'basics' | 'single'
type Placement = [string, number, number, number, number, number]
const placements: Record<LayoutName, Placement[]> = {
  single: [['shirt', 9, 2, 83, 86, -7]],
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
  const thumbnail = height < 365 ? 0.5 : width < 380 ? 0.7 : 0.84
  const factor = large ? Math.min(1.88, Math.max(1, (height - 410) / 160)) : thumbnail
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
          {large && name !== 'single' && (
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

type Props = {
  list: () => void
  basics: () => void
  photo: () => void
  scan: () => void
  outfit: () => void
  wide?: boolean
  guest?: boolean
}
export function WardrobeStart({ list, basics, photo, scan, outfit, wide, guest }: Props) {
  const { width, height } = useWindowDimensions()
  const oneRow = wide && (width >= 690 || (width >= 535 && height < 500))
  const side = oneRow ? width >= 1120 : width >= 530
  const small = width < 370 || (oneRow && (width < 690 || height < 420))
  const gap = small ? 8 : 12
  const choices = [
    {
      name: 'basics',
      title: 'Pick basics',
      label: 'Pick basics',
      hint: 'No photos needed',
      on: basics,
      bg: lilac,
    },
    {
      name: 'single',
      title: 'One item',
      label: 'Add one item from a photo',
      hint: 'Take or pick a photo',
      on: photo,
      bg: '#edf3f8',
    },
    {
      name: 'outfit',
      title: 'Outfit photo',
      label: 'Outfit photo',
      hint: 'What you’re wearing',
      on: outfit,
      bg: '#eff3f2',
    },
    {
      name: 'flat',
      title: 'Lay out items',
      label: 'Lay out items',
      hint: '2–6 in one photo',
      on: scan,
      bg: '#f6f1e9',
    },
  ] as const
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -gap / 2, rowGap: gap }}>
      {guest && (
        <View style={{ width: '100%', paddingHorizontal: gap / 2 }}>
          <T color={muted} size={14} style={{ lineHeight: 20 }}>
            {Platform.OS === 'web'
              ? 'Pick basics now, or sign in to add photos.'
              : 'Pick basics here, or sign in on the web to add photos.'}
          </T>
        </View>
      )}
      {choices.map(({ name, title, label, hint, on, bg }) => (
        <View key={name} style={{ paddingHorizontal: gap / 2, width: oneRow ? '25%' : '50%' }}>
          <Tap
            label={label}
            hint={hint}
            on={on}
            style={[
              side ? row : center,
              {
                flexGrow: 1,
                backgroundColor: bg,
                borderRadius: 18,
                paddingVertical: small ? 9 : 12,
                paddingHorizontal: side ? 12 : 6,
                gap: side ? 10 : 5,
              },
            ]}
          >
            <Layout name={name} />
            <View style={[{ gap: 2 }, side ? { flex: 1 } : center]}>
              <T size={small ? 15 : 17} f="s">
                {title}
              </T>
              <T color={muted} size={small ? 12 : 14} style={{ textAlign: side ? 'left' : 'center' }}>
                {hint}
              </T>
            </View>
            {side && <ChevronRight size={17} color={muted} />}
          </Tap>
        </View>
      ))}
      <View
        style={[row, { width: '100%', gap: 10, justifyContent: 'center', paddingHorizontal: gap / 2 }]}
      >
        <T size={14} color={muted} style={{ flexShrink: 1 }}>
          Prefer to type?
        </T>
        <Tap label="Add a list" on={list} style={[row, { gap: 6, minHeight: 44 }]}>
          <ListPlus size={17} color={accent} />
          <T f="s" size={14} color={accent}>
            Add a list
          </T>
        </Tap>
      </View>
    </View>
  )
}

export function ScanStart({
  pick,
  back,
  mode,
  signIn,
  basics,
}: {
  pick: (camera: boolean) => void
  back: () => void
  mode: 'outfit' | 'flat' | 'single'
  signIn?: () => void
  basics?: () => void
}) {
  const outfit = mode === 'outfit'
  const single = mode === 'single'
  const { height, width } = useWindowDimensions()
  const compact = height < 730
  const browserOnly = !!signIn && Platform.OS !== 'web'
  const button = { flex: 1, paddingHorizontal: 5 }
  return (
    <View style={{ gap: compact ? 10 : 18 }}>
      <Tap label="Back to add item" on={back} style={[row, { gap: 6, minHeight: 44 }]}>
        <ArrowLeft size={16} color={accent} />
        <T f="m" size={14} color={accent}>
          All ways to add
        </T>
      </Tap>
      {height >= 500 && (
        <View
          style={[
            center,
            {
              padding: 11,
              backgroundColor: single ? '#edf3f8' : outfit ? lilac : '#f6f1e9',
              borderRadius: 18,
            },
          ]}
        >
          <Layout name={mode} large />
        </View>
      )}
      <View style={{ gap: 7 }}>
        {height >= 365 && (
          <T size={20} f="s">
            {single ? 'Photograph one item' : outfit ? 'Scan your outfit' : 'One photo, several pieces'}
          </T>
        )}
        <T color={muted} style={{ lineHeight: 21 }}>
          {single
            ? 'Show the whole item against a plain background. We’ll remove the background and suggest details.'
            : outfit
              ? 'Use a well-lit photo of one person. Show shoes and layers clearly.'
              : 'Lay 2–6 items apart on a plain surface. Keep pairs together and shoot from above.'}
        </T>
      </View>
      <View style={[row, { gap: 9, alignItems: 'flex-start' }]}>
        <ShieldCheck color={accent} size={19} />
        <T size={14} color={muted} style={{ lineHeight: 20, flex: 1 }}>
          {browserOnly
            ? 'Open AskCloset in a browser to sign in and scan photos.'
            : single
              ? 'Leave faces out. Our server analyzes the photo. Review the result before you save.'
              : outfit
                ? 'Crop out faces first. Our server analyzes the full photo. Save only the cutouts you choose.'
                : 'Our server analyzes the photo. Choose the cutouts to save.'}
        </T>
      </View>
      <SheetFooter>
        {signIn ? (
          <View style={[row, { gap: 10 }]}>
            {!browserOnly && (
              <Action
                label="Sign in for photos"
                caption={width < 390 ? 'Sign in to scan' : undefined}
                icon={width < 390 ? undefined : Camera}
                style={button}
                on={signIn}
              />
            )}
            {basics && (
              <Action
                label="Pick basics"
                icon={LayoutGrid}
                secondary={!browserOnly}
                style={button}
                on={() => basics()}
              />
            )}
          </View>
        ) : (
          <View style={{ gap: 10, flexDirection: compact ? 'row' : 'column' }}>
            <Action
              icon={Camera}
              label={single ? 'Take a photo' : outfit ? 'Take outfit photo' : 'Take group photo'}
              caption={compact ? 'Camera' : undefined}
              style={compact && button}
              on={() => pick(true)}
            />
            <Action
              icon={Images}
              secondary
              label={single ? 'Choose photo' : outfit ? 'Choose outfit photo' : 'Choose group photo'}
              caption={compact ? 'Library' : undefined}
              style={compact && button}
              on={() => pick(false)}
            />
          </View>
        )}
      </SheetFooter>
    </View>
  )
}
