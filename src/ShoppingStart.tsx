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
  Sparkles,
  PencilLine,
  ShoppingBag,
  Shirt,
} from 'lucide-react-native'
import { Budget } from './Budget'
import { closetGuide } from './closetGuide'
import { examples } from './purchase'
import { freshData, type Piece } from './stylist'
import { type ShoppingEntry, type budgetLeft, euro } from './journal'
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

// Only render these small shared files for sample artwork. Personal and
// full-screen photos keep their usual source, recoloring and error handling.
function SamplePreview({ item, shadow }: { item: Piece; shadow?: boolean }) {
  if (Platform.OS !== 'web') return <Photo item={item} shadow={shadow} />
  return (
    <img
      src={'/catalog/' + item.id + '.webp'}
      alt=""
      draggable={false}
      decoding="async"
      style={{
        width: '100%',
        height: '100%',
        objectFit: 'contain',
        filter: shadow ? 'drop-shadow(1px 5px 5px rgba(40,22,18,.14))' : undefined,
      }}
    />
  )
}

// Compose actual garment assets at their own aspect ratios. The corner marks
// point to the piece being considered and keep the rest of the outfit visible.
function Illustration({
  small,
  press,
  showCaption,
}: {
  small: boolean
  press: () => void
  showCaption: boolean
}) {
  const { width: w, height: h } = useWindowDimensions()
  const compact = h < 510 && w > 545
  const scale = compact
    ? Math.min(0.61, (w - 155) / 1100)
    : small
      ? Math.min(0.6, (w - 72) / 900)
      : Math.min(1.13, (w - 122) / 1100)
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
            <SamplePreview item={get(id)} shadow />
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
        {showCaption && !small && !compact && (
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
  budget?: ReturnType<typeof budgetLeft>
  recent?: ReactNode
  guest: boolean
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
        <T size={small ? 24 : 31} f="h" heading={2}>
          Sample finds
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
                <SamplePreview item={p} shadow />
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

function ClosetStep({
  own,
  guest,
  add,
  basics,
  wardrobe,
}: Pick<Props, 'own' | 'guest' | 'add' | 'basics' | 'wardrobe'>) {
  const { width: w } = useWindowDimensions()
  const compact = w < 720
  const newCloset = !own.length
  const { building, hint } = closetGuide(own)
  const pieces = newCloset ? ['jeans', 'cherry', 'sneakers'].map(get) : own.slice(0, 3)
  const title = newCloset ? 'Your wardrobe' : 'My wardrobe'
  return (
    <View
      style={{
        borderRadius: compact ? 19 : 24,
        borderColor: line,
        borderWidth: 1,
        padding: compact ? (w < 365 ? 12 : 16) : 22,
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
              {newCloset ? <SamplePreview item={p} /> : <Photo thumbnail item={p} />}
            </View>
          ))}
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={[row, { gap: 6 }]}>
            <T f="s" size={compact ? 16 : 19} style={{ flexShrink: 1 }}>
              {title}
            </T>
            {!newCloset && <ChevronRight size={16} color={muted} />}
          </View>
          <T color={muted} style={{ lineHeight: compact ? 19 : 22 }} size={compact ? 14 : 15}>
            {newCloset && !guest ? 'Add clothes you own to see what matches.' : hint}
          </T>
        </View>
      </Tap>
      {building ? (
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
          {!guest && (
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
          )}
        </View>
      ) : (
        !compact && (
          <Action
            label={guest ? 'Pick basics' : 'Add clothes'}
            icon={Shirt}
            secondary
            on={guest ? basics : add}
            style={{ height: 44 }}
          />
        )
      )}
    </View>
  )
}

export function ShoppingStart(props: Props) {
  const {
    own,
    guest,
    example,
    photo,
    link,
    describe,
    help,
    recent,
    wishlist,
    budget,
    journal,
    openWish,
  } = props
  const { width: w, height: h } = useWindowDimensions()
  const landscape = h < 510 && w > 545
  const small = w < 780 && !landscape,
    tiny = w < 370
  const pad = small ? (tiny ? 16 : 21) : landscape ? 18 : w < 1100 ? 30 : 47
  const size = small ? Math.min(49, w * 0.093) : Math.min(landscape ? 36 : 64, w * 0.05)
  const grad = 'shop' + useId().replace(/[^a-z0-9]/gi, '')
  const short = !!props.video && (w < 490 || (!small && w < 1060))
  const compact = landscape && w < 860
  const sampleAction = {
    label: tiny ? 'Try it' : 'Try a sample',
    hint: 'Check the cardigan in the sample wardrobe',
    icon: Sparkles,
    on: () => example(0),
  }
  const describeAction = {
    label: 'Describe an item',
    caption: tiny || compact ? 'Describe' : 'Describe item',
    icon: PencilLine,
    on: describe,
  }
  const cameraAction = {
    label: 'Take a photo',
    caption: tiny || compact ? 'Camera' : undefined,
    icon: Camera,
    on: () => photo(true),
  }
  const uploadAction = {
    label: 'Upload photo',
    caption: w < 438 || compact ? 'Upload' : undefined,
    icon: ImagePlus,
    on: () => photo(false),
  }
  const buttons = !guest
    ? [cameraAction, uploadAction]
    : own.length
      ? [describeAction, sampleAction]
      : [sampleAction, describeAction]
  const actions = (
    <View style={{ gap: small || landscape ? 4 : 10 }}>
      <View style={[row, { gap: tiny || compact ? 7 : small ? 9 : 13 }]}>
        {buttons.map((button, index) => (
          <Action
            key={button.label}
            {...button}
            secondary={index === 1}
            style={{
              flex: small || w < 930 ? 1 : undefined,
              height: landscape ? 44 : small ? 48 : 52,
              paddingHorizontal: small || w < 930 ? 4 : 20,
              gap: 6,
              ...(index === 1 && { borderColor: '#e6dfeb' }),
            }}
          />
        ))}
      </View>
      <View
        style={[
          row,
          {
            gap: w < 355 ? 5 : tiny || compact ? 7 : short ? 10 : 16,
            flexWrap: 'wrap',
            justifyContent: small ? 'center' : 'flex-start',
          },
        ]}
      >
        {guest ? (
          <Tap
            label={Platform.OS === 'web' ? 'Sign in for photos' : 'How to check photos'}
            on={() => photo(true)}
            style={[row, { minHeight: 44, gap: 5 }]}
          >
            {w >= 355 && <Camera size={17} color={accent} />}
            <T f="s" color={accent} size={small || compact ? 13 : 14}>
              {Platform.OS === 'web' ? 'Sign in for photos' : 'Photo help'}
            </T>
          </Tap>
        ) : (
          <Tap
            label="Describe an item"
            on={describe}
            style={[row, { minHeight: 44, gap: tiny ? 4 : 6 }]}
          >
            <PencilLine color={accent} size={16} />
            <T f="s" color={accent} size={small || compact ? 13 : 14}>
              {short ? 'Describe' : 'Describe an item'}
            </T>
          </Tap>
        )}
        <View style={{ height: 15, width: 1, backgroundColor: '#dbd2e8' }} />
        <Tap label="Check a product link" on={link} style={[row, { minHeight: 44, gap: tiny ? 4 : 6 }]}>
          <Link2 color={accent} size={17} />
          <T f="s" color={accent} size={small || compact ? 13 : 14}>
            {short ? 'Link' : 'Product link'}
          </T>
        </Tap>
        {props.video && (
          <>
            <View style={{ height: 15, width: 1, backgroundColor: '#dbd2e8' }} />
            <Tap label="Check a 3D scan" on={props.video} style={[row, { minHeight: 44, gap: 5 }]}>
              <Box color={accent} size={16} />
              <T f="s" color={accent} size={small || compact ? 13 : 14}>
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
          paddingTop: landscape ? 14 : small ? 22 : 20,
          paddingBottom: landscape ? 4 : small ? 6 : 21,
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
        <View style={[spread, { gap: small ? 2 : landscape ? 10 : 24, marginBottom: small ? 16 : 0 }]}>
          <View
            style={{
              flex: 1,
              gap: landscape ? 9 : small ? 10 : 19,
              paddingVertical: small || landscape ? 0 : 18,
            }}
          >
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
              size={landscape ? 14 : small ? (tiny ? 13 : 15) : w < 980 ? 16 : 19}
              color="#544d5b"
              style={{
                maxWidth: 470,
                lineHeight: landscape ? 19 : small ? (tiny ? 18 : 21) : w < 980 ? 23 : 28,
              }}
            >
              {small || landscape
                ? 'Before you buy, check it against the clothes you own.'
                : (guest ? 'Check it before you buy. ' : 'Snap a photo before you buy. ') +
                  'See similar pieces you own and outfits you could wear.'}
            </T>
            {!small && actions}
          </View>
          <Illustration small={small} showCaption={!guest} press={() => example(0)} />
        </View>
        {small && actions}
      </View>
      {recent}
      <ClosetStep {...props} />
      {budget && <Budget {...budget} on={journal} />}
      {!!wishlist.length && (
        <View style={{ gap: 12 }}>
          <View style={spread}>
            <T f="h" size={small ? 24 : 31} heading={2}>
              Wishlist
            </T>
            <Tap
              label="View all"
              hint="Shopping history and wishlist"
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
                hint={priceCents === undefined ? undefined : euro(priceCents)}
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
                  <Photo thumbnail item={p} />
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
        <Tap
          label="How it works"
          hint="How shopping checks work"
          on={help}
          style={[row, { gap: 7, minHeight: 42 }]}
        >
          <CircleHelp color={muted} size={17} />
          <T f="m" color={muted} size={14}>
            How it works
          </T>
        </Tap>
        {!wishlist.length && (
          <Tap
            label="My finds"
            hint="Shopping history and wishlist"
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
            {guest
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
