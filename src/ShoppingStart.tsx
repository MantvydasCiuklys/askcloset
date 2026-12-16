import React, { useId, type ReactNode } from 'react'
import { Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { Defs, LinearGradient, Path, Rect, Stop, Svg } from 'react-native-svg'
import {
  ArrowRight,
  ArrowUpRight,
  Box,
  Camera,
  ChevronRight,
  CircleHelp,
  ImagePlus,
  Link2,
  LockKeyhole,
  PencilLine,
  ShoppingBag,
  Shirt,
} from 'lucide-react-native'
import { examples } from './purchase'
import { freshData, type Piece } from './stylist'
import { type ShoppingEntry, euro } from './journal'
import {
  Action,
  Photo,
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
  spread,
  Stars,
  tile,
} from './ui'

const stock = [...freshData().items, ...examples]
const get = (id: string) => stock.find((piece) => piece.id === id)!
const names = ['Red cardigan', 'Leather bomber', 'Olive bag', 'Ankle boots']
const colors = ['#F8F1EF', '#F3EFE9', '#EFF2EA', '#EEEDF4']

// Compose actual garment assets at their own aspect ratios. The corner marks
// point to the piece being considered and keep the rest of the outfit visible.
function Illustration({ small, press }: { small: boolean; press: () => void }) {
  const { width: w } = useWindowDimensions()
  const scale = small ? Math.min(0.6, (w - 72) / 900) : Math.min(1.13, (w - 122) / 1100)
  return (
    <Tap
      label="See a cardigan example"
      on={press}
      style={[center, { width: scale * 476, height: scale * 346 }]}
      hover={{ transform: [{ scale: 1.025 }] }}
    >
      <View pointerEvents="none" style={{ width: scale * 476, height: scale * 346 }}>
        {[
          { id: 'jeans', x: 258, y: 7, width: 166, height: 316, rotate: 11 },
          { id: 'blackbag', x: 29, y: 200, width: 125, height: 131, rotate: -12 },
          { id: 'cherry', x: 52, y: 36, width: 216, height: 185, rotate: -10 },
          { id: 'sneakers', x: 140, y: 232, width: 178, height: 106, rotate: -12 },
          { id: 'glasses', x: 215, y: 5, width: 75, height: 41, rotate: 13 },
        ].map(({ id, x, y, width, height, rotate }) => (
          <View
            key={id}
            style={{
              position: 'absolute',
              left: x * scale,
              top: y * scale,
              width: width * scale,
              height: height * scale,
              transform: [{ rotate: rotate + 'deg' }],
            }}
          >
            <Photo item={get(id)} shadow />
          </View>
        ))}
        <View style={[StyleSheet.absoluteFill]}>
          <Svg viewBox="0 0 476 346" width="100%" height="100%">
            <Path
              d="M37 69 V49 Q37 35 51 35 H71 M241 35 H261 Q275 35 275 49 V69 M275 193 V213 Q275 227 261 227 H241 M71 227 H51 Q37 227 37 213 V193"
              stroke={accent}
              strokeWidth={small ? 5 : 3.2}
              strokeLinecap="round"
              fill="none"
            />
          </Svg>
        </View>
        <View style={{ position: 'absolute', right: 6 * scale, top: 24 * scale }}>
          <Stars color="#9867db" size={40 * scale} />
        </View>
        {!small && (
          <View
            style={[
              row,
              {
                position: 'absolute',
                right: 10,
                bottom: 9,
                gap: 6,
                paddingVertical: 10,
                paddingHorizontal: 15,
                backgroundColor: paper,
                borderRadius: 24,
              },
            ]}
          >
            <T f="s" size={14}>
              See an example
            </T>
            <ArrowUpRight size={16} color={ink} />
          </View>
        )}
      </View>
    </Tap>
  )
}

type Props = {
  own: Piece[]
  wishlist: ShoppingEntry[]
  recent?: ReactNode
  demo: boolean
  example: (n: number) => void
  photo: (camera: boolean) => void
  link: () => void
  describe: () => void
  video?: () => void
  add: () => void
  basics: () => void
  wardrobe: () => void
  openWish: (entry: ShoppingEntry) => void
  journal: () => void
  help: () => void
}

function ExampleRack({ example, own }: Pick<Props, 'example' | 'own'>) {
  const { width: w } = useWindowDimensions()
  const small = w < 660
  const gap = small ? 11 : 20
  return (
    <View style={{ gap: small ? 13 : 18 }}>
      <View style={[spread, { gap: 10 }]}>
        <T size={small ? 24 : 31} f="h">
          Try an example
        </T>
        {!small && (
          <T color={muted} size={15}>
            {own.length ? 'See what works with your wardrobe.' : 'Explore with a sample wardrobe.'}
          </T>
        )}
      </View>
      <View style={[row, { gap, alignItems: 'flex-start' }]}>
        {examples.map((p, i) => (
          <Tap
            key={p.id}
            on={() => example(i)}
            label={'Check example ' + p.name}
            style={{ flex: 1, minWidth: 0, gap: small ? 7 : 11 }}
            hover={{ transform: [{ translateY: -3 }] }}
          >
            <View
              style={[
                center,
                {
                  width: '100%',
                  height: small ? Math.min(135, w * 0.245) : Math.min(192, w * 0.154),
                  backgroundColor: colors[i],
                  borderRadius: small ? 15 : 21,
                  padding: small ? Math.max(6, w * 0.024) : 18,
                },
              ]}
            >
              <View
                style={{
                  width: '100%',
                  height: '100%',
                  transform: [{ rotate: [-7, 4, -8, 6][i] + 'deg' }],
                }}
              >
                <Photo item={p} shadow />
              </View>
              {!small && (
                <View
                  style={[
                    center,
                    {
                      position: 'absolute',
                      right: 12,
                      top: 12,
                      borderRadius: 18,
                      backgroundColor: paper,
                      width: 32,
                      height: 32,
                    },
                  ]}
                >
                  <ArrowUpRight size={17} color={ink} />
                </View>
              )}
            </View>
            <T f="m" size={small ? 13 : 16} style={{ textAlign: small ? 'center' : 'left' }}>
              {small ? ['Cardigan', 'Jacket', 'Bag', 'Boots'][i] : names[i]}
            </T>
          </Tap>
        ))}
      </View>
    </View>
  )
}

function ClosetStep({ own, add, basics, wardrobe }: Pick<Props, 'own' | 'add' | 'basics' | 'wardrobe'>) {
  const { width: w } = useWindowDimensions()
  const compact = w < 720
  const newCloset = !own.length
  const first = own.length < 3
  const pieces = newCloset ? ['jeans', 'cherry', 'sneakers'].map(get) : own.slice(0, 3)
  const title = newCloset ? 'Make it personal' : 'My wardrobe'
  return (
    <View
      style={{
        borderRadius: compact ? 19 : 24,
        borderColor: line,
        borderWidth: 1,
        padding: compact ? 17 : 23,
        gap: compact ? 14 : 22,
        flexDirection: compact ? 'column' : 'row',
        alignItems: compact ? 'stretch' : 'center',
      }}
    >
      <Tap
        label={newCloset ? 'Build my wardrobe' : 'View wardrobe'}
        on={newCloset ? basics : wardrobe}
        style={[row, { gap: compact ? 12 : 20, flex: compact ? undefined : 1 }]}
      >
        <View
          style={{
            height: compact ? 61 : 74,
            width: (compact ? 43 : 56) + (pieces.length - 1) * (compact ? 21 : 29),
          }}
        >
          {pieces.map((p, i) => (
            <View
              key={p.id}
              style={[
                center,
                {
                  position: 'absolute',
                  left: i * (compact ? 21 : 29),
                  top: i === 1 ? 0 : 4,
                  backgroundColor: ['#edf1f7', '#f2eaf8', '#f8f2ea'][i],
                  width: compact ? 43 : 56,
                  height: compact ? 56 : 69,
                  padding: 3,
                  borderColor: paper,
                  borderWidth: 2,
                  borderRadius: 12,
                  transform: [{ rotate: (i - (pieces.length - 1) / 2) * 12 + 'deg' }],
                },
              ]}
            >
              <Photo item={p} />
            </View>
          ))}
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={[row, { gap: 6 }]}>
            <T f="s" size={compact ? 16 : 19}>
              {title}
            </T>
            {!newCloset && <ChevronRight size={16} color={muted} />}
          </View>
          <T color={muted} style={{ lineHeight: compact ? 19 : 22 }} size={compact ? 14 : 15}>
            {newCloset
              ? 'Add clothes you own to see what matches.'
              : own.length +
                (own.length === 1 ? ' piece' : ' pieces') +
                (first ? ' · Add a few favorites for more looks.' : ' to check against when you shop.')}
          </T>
        </View>
      </Tap>
      {first ? (
        <View style={[row, { gap: compact ? 9 : 12 }]}>
          <Action
            icon={Shirt}
            label="Pick basics"
            secondary
            on={basics}
            style={{
              flex: compact ? 1 : undefined,
              backgroundColor: tile,
              borderColor: tile,
              height: 44,
              paddingHorizontal: compact ? 6 : 15,
              gap: 6,
            }}
          />
          <Action
            icon={ImagePlus}
            label="Add photos"
            caption={w < 360 ? 'Photos' : undefined}
            secondary
            on={add}
            style={{
              flex: compact ? 1 : undefined,
              height: 44,
              paddingHorizontal: compact ? 6 : 15,
              gap: 6,
            }}
          />
        </View>
      ) : (
        !compact && <Action label="Add clothes" icon={Shirt} secondary on={add} style={{ height: 44 }} />
      )}
    </View>
  )
}

export function ShoppingStart(props: Props) {
  const { own, demo, example, photo, link, describe, help, recent, wishlist, journal, openWish } = props
  const { width: w } = useWindowDimensions()
  const small = w < 780,
    tiny = w < 370
  const pad = small ? (tiny ? 16 : 21) : w < 1100 ? 30 : 47
  const size = small ? Math.min(49, w * 0.093) : Math.min(64, w * 0.05)
  const grad = 'shop' + useId().replace(/[^a-z0-9]/gi, '')
  const short = !!props.video && (w < 460 || (w >= 780 && w < 950))
  const actions = (
    <View style={{ gap: small ? 7 : 10 }}>
      {demo && (
        <View
          style={[row, { gap: 6, justifyContent: small ? 'center' : 'flex-start', paddingBottom: 3 }]}
        >
          <LockKeyhole color={muted} size={14} />
          <T color={muted} f="m" size={tiny ? 12 : 13} style={{ flexShrink: 1 }}>
            {Platform.OS === 'web'
              ? 'Sign in for photos or describe it below.'
              : 'Use a browser for photo checks.'}
          </T>
        </View>
      )}
      <View style={[row, { gap: small ? 9 : 13 }]}>
        <Action
          label="Take a photo"
          caption={tiny ? 'Camera' : undefined}
          icon={Camera}
          on={() => photo(true)}
          style={{
            flex: small ? 1 : undefined,
            height: small ? 48 : 52,
            paddingHorizontal: small ? 5 : 20,
            gap: 6,
          }}
        />
        <Action
          label="Upload photo"
          caption={w < 438 ? 'Upload' : undefined}
          icon={ImagePlus}
          secondary
          on={() => photo(false)}
          style={{
            flex: small ? 1 : undefined,
            height: small ? 48 : 52,
            paddingHorizontal: small ? 5 : 20,
            gap: 6,
            borderColor: '#e6dfeb',
          }}
        />
      </View>
      <View
        style={[
          row,
          {
            gap: tiny ? 8 : short ? 12 : 16,
            flexWrap: 'wrap',
            justifyContent: small ? 'center' : 'flex-start',
          },
        ]}
      >
        <Tap label="Describe an item" on={describe} style={[row, { minHeight: 39, gap: 6 }]}>
          <PencilLine color={accent} size={16} />
          <T f="s" color={accent} size={small ? 13 : 14}>
            {short ? 'Describe' : 'Describe an item'}
          </T>
        </Tap>
        <View style={{ height: 15, width: 1, backgroundColor: '#dbd2e8' }} />
        <Tap label="Check a product link" on={link} style={[row, { minHeight: 39, gap: 6 }]}>
          <Link2 color={accent} size={17} />
          <T f="s" color={accent} size={small ? 13 : 14}>
            {short ? 'Link' : 'Product link'}
          </T>
        </Tap>
        {props.video && (
          <>
            <View style={{ height: 15, width: 1, backgroundColor: '#dbd2e8' }} />
            <Tap label="Check a 3D scan" on={props.video} style={[row, { minHeight: 39, gap: 5 }]}>
              <Box color={accent} size={16} />
              <T f="s" color={accent} size={small ? 13 : 14}>
                3D scan
              </T>
            </Tap>
          </>
        )}
      </View>
    </View>
  )
  return (
    <View style={{ gap: small ? 22 : 30 }}>
      <View
        style={{
          borderRadius: small ? 24 : 32,
          overflow: 'hidden',
          backgroundColor: '#F3EFF9',
          paddingLeft: pad,
          paddingRight: small ? pad : pad * 0.7,
          paddingTop: small ? 23 : 20,
          paddingBottom: small ? 9 : 21,
        }}
      >
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id={grad} x1="0%" y1="0%" x2="95%" y2="65%">
                <Stop offset="0%" stopColor="#faf3ef" />
                <Stop offset="55%" stopColor="#f4effb" />
                <Stop offset="100%" stopColor="#ece4fa" />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill={'url(#' + grad + ')'} />
          </Svg>
        </View>
        <View style={[spread, { gap: small ? 2 : 24, marginBottom: small ? 18 : 0 }]}>
          <View style={{ flex: 1, gap: small ? 11 : 20, paddingVertical: small ? 0 : 20 }}>
            <Text
              accessibilityRole="header"
              style={{
                fontFamily: font.h,
                fontSize: size,
                lineHeight: Math.round(1.12 * size),
                color: ink,
                letterSpacing: -0.05 * size,
              }}
            >
              Will I{small ? '\n' : ' '}
              <Text style={{ fontFamily: font.i, color: accent }}>wear it?</Text>
            </Text>
            <T
              size={small ? (tiny ? 13 : 15) : w < 980 ? 16 : 19}
              color="#544d5b"
              style={{ maxWidth: 470, lineHeight: small ? (tiny ? 18 : 21) : w < 980 ? 23 : 28 }}
            >
              {small
                ? 'Find lookalikes and outfits in your wardrobe.'
                : 'Snap a photo before you buy. See similar pieces you own and outfits you could wear.'}
            </T>
            {!small && actions}
          </View>
          <Illustration small={small} press={() => example(0)} />
        </View>
        {small && actions}
      </View>
      {recent}
      <ClosetStep {...props} />
      {!!wishlist.length && (
        <View style={{ gap: 12 }}>
          <View style={spread}>
            <T f="h" size={small ? 24 : 31}>
              Wishlist
            </T>
            <Tap
              label="Shopping history and wishlist"
              on={journal}
              style={[row, { gap: 6, minHeight: 38 }]}
            >
              <T color={accent} f="s" size={14}>
                View all
              </T>
              <ArrowRight color={accent} size={16} />
            </Tap>
          </View>
          <View style={[row, { gap: 13 }]}>
            {wishlist.slice(0, small ? 2 : 4).map(({ piece: p, priceCents }, i) => (
              <Tap
                key={p.id}
                label={'Check again, ' + p.name}
                on={() => openWish(wishlist[i])}
                style={[
                  row,
                  {
                    gap: 10,
                    flex: 1,
                    maxWidth: small ? '50%' : '33%',
                    padding: 9,
                    backgroundColor: tile,
                    borderRadius: 16,
                  },
                ]}
              >
                <View style={{ height: 60, width: small ? 48 : 62 }}>
                  <Photo item={p} />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <T f="s" lines={2} size={14}>
                    {p.name}
                  </T>
                  <T size={13} color={muted}>
                    {priceCents === undefined ? 'Check again' : euro(priceCents)}
                  </T>
                </View>
              </Tap>
            ))}
          </View>
        </View>
      )}
      <ExampleRack example={example} own={own} />
      <View
        style={[
          spread,
          { borderTopWidth: 1, borderColor: line, paddingTop: 9, gap: 10, flexWrap: 'wrap' },
        ]}
      >
        <Tap label="How shopping checks work" on={help} style={[row, { gap: 7, minHeight: 42 }]}>
          <CircleHelp color={muted} size={17} />
          <T f="m" color={muted} size={14}>
            How it works
          </T>
        </Tap>
        {!wishlist.length && (
          <Tap
            label="Shopping history and wishlist"
            on={journal}
            style={[row, { gap: 7, minHeight: 42 }]}
          >
            <ShoppingBag color={muted} size={17} />
            <T f="m" color={muted} size={14}>
              My finds
            </T>
          </Tap>
        )}
        {!small && (
          <T color={muted} size={14}>
            {demo
              ? 'Guest items stay in this browser.'
              : Platform.OS === 'web'
                ? 'You can also drop a photo or paste a screenshot.'
                : ''}
          </T>
        )}
      </View>
    </View>
  )
}
