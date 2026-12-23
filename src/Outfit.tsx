import { OutfitCardButton } from './OutfitCardButton'
import { ProductImage as Image } from './ProductImage'
import React, { useEffect, useRef, useState } from 'react'
import {
  Animated,
  View,
  useWindowDimensions,
  PanResponder,
  Platform,
  type ViewStyle,
} from 'react-native'
import {
  CalendarDays as CalendarIcon,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  Layers3,
  LockKeyhole,
  Plus,
  Shirt,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  X,
  WashingMachine,
} from 'lucide-react-native'
import {
  Piece,
  Data,
  Look,
  Style,
  type Occasion,
  occasions,
  styles,
  partOf,
  isPersonal,
  keyFor,
  localDate,
} from './stylist'
import { shortDate } from './planDates'
import { backgrounds, layout } from './collageLayout'
import { ChoiceField } from './ChoiceField'
import { useReducedMotion } from './motion'
import { wasWorn, wearOf } from './wear'
import {
  Tap,
  T,
  Photo,
  Round,
  Action,
  ink,
  muted,
  accent,
  line,
  lilac,
  tile,
  row,
  spread,
  center,
} from './ui'

export { backgrounds } from './collageLayout'
export function Collage({
  items,
  onItem,
  tint = 0,
  portrait = false,
  style,
  children,
}: {
  items: Piece[]
  onItem?: (p: Piece) => void
  tint?: number
  portrait?: boolean
  style?: ViewStyle
  children?: React.ReactNode
}) {
  const [box, setBox] = useState({ width: 0, height: 0 })
  // Fill the narrower, paired shopping cards without stretching garment photos.
  const sceneWidth = portrait ? 570 : 690
  const sceneHeight = portrait ? 570 : 488
  const scale = Math.min(box.width / sceneWidth, box.height / sceneHeight)
  return (
    <View
      style={[
        center,
        { overflow: 'hidden', backgroundColor: backgrounds[tint % backgrounds.length] },
        style,
      ]}
      onLayout={(e) => setBox(e.nativeEvent.layout)}
    >
      {scale > 0 && (
        <View style={{ position: 'absolute', width: sceneWidth * scale, height: sceneHeight * scale }}>
          {layout(items).map(([p, cx, cy, w, h, angle]) => {
            if (!p) return null
            const rect: ViewStyle = {
              position: 'absolute',
              left: ((cx * sceneWidth) / 690 - w / 2) * scale,
              top: ((cy * sceneHeight) / 488 - h / 2) * scale,
              width: w * scale,
              height: h * scale,
              transform: [{ rotate: angle + 'deg' }],
            }
            return onItem ? (
              <Tap
                key={p.id}
                on={() => onItem(p)}
                style={rect}
                label={p.name}
                hover={{ transform: [{ rotate: angle + 'deg' }, { scale: 1.04 }] }}
              >
                <Garment item={p} />
              </Tap>
            ) : (
              <View key={p.id} style={rect}>
                <Garment item={p} />
              </View>
            )
          })}
        </View>
      )}
      {children}
    </View>
  )
}
type KeepControls = {
  pinned?: Piece
  kept: readonly string[]
  toggleKeep: (id: string) => void
  clearKept: () => void
}
type TodayProps = KeepControls & {
  data: Data
  looks: Look[]
  index: number
  style: Style
  setIndex: (n: number) => void
  generating: boolean
  generate: () => void
  rate: (n: number) => void
  // What a look still needs, when it is not complete.
  finish?: { label: string; on: () => void }
  save: () => void
  wear?: () => void
  wash: () => void
  target?: string
  open: (what: 'look' | 'plan') => void
  chooseOccasion: (value: Occasion) => void
  chooseStyle: (value: Style) => void
  unpin: () => void
  onItem: (p: Piece) => void
}
function KeepPieces({ items, pinned, kept, toggleKeep, clearKept }: KeepControls & { items: Piece[] }) {
  const { width } = useWindowDimensions()
  const small = width < 600
  const locks = kept.length + Number(!!pinned)
  const tiny = width < 360 && items.length === 6
  return (
    <View style={{ gap: 6, marginTop: small ? 10 : 14 }}>
      <View style={[spread, { minHeight: 28, gap: 6 }]}>
        <View style={[row, { gap: 7, flexShrink: 1 }]} accessibilityLiveRegion="polite">
          <LockKeyhole size={15} color={accent} strokeWidth={2} />
          <T f="s" size={14} color={locks ? accent : ink} style={{ flexShrink: 1 }}>
            {locks ? 'Keeping ' + locks + (locks === 1 ? ' piece' : ' pieces') : 'Choose pieces to keep'}
          </T>
        </View>
        {!!locks && (
          <Tap
            label="Unlock all pieces"
            on={clearKept}
            style={[row, { gap: 4, paddingHorizontal: 3, minHeight: 28 }]}
          >
            <T size={13} color={muted} f="m">
              Clear all
            </T>
            <X size={14} color={muted} />
          </Tap>
        )}
      </View>
      <View style={[row, { gap: tiny ? 4 : small ? 7 : 9 }]}>
        {items.map((item) => {
          const locked = pinned?.id === item.id || kept.includes(item.id)
          return (
            <Tap
              key={item.id}
              label={(locked ? 'Unlock ' : 'Keep ') + item.name}
              selected={locked}
              on={() => toggleKeep(item.id)}
              style={[
                center,
                {
                  flex: 1,
                  maxWidth: small ? 60 : 68,
                  height: small ? 49 : 57,
                  padding: tiny ? 3 : 5,
                  borderWidth: 1.5,
                  borderColor: locked ? accent : 'transparent',
                  backgroundColor: locked ? lilac : tile,
                  borderRadius: 12,
                },
              ]}
              hover={{ borderColor: locked ? accent : '#cbb2ec', backgroundColor: lilac }}
            >
              <Photo item={item} />
              {locked && (
                <View
                  style={[
                    center,
                    {
                      position: 'absolute',
                      right: -3,
                      top: -4,
                      width: 19,
                      height: 19,
                      backgroundColor: accent,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: 'white',
                    },
                  ]}
                >
                  <LockKeyhole size={11} color="white" strokeWidth={2.2} />
                </View>
              )}
            </Tap>
          )
        })}
      </View>
    </View>
  )
}

export function DailyCard(props: TodayProps) {
  const { data, looks, index, setIndex, generate, save, open, onItem, pinned, unpin, rate } = props
  const look = looks[index]
  const items = partOf(data.items, look)
  const key = keyFor(look),
    saved = data.saved.some((l) => keyFor(l) === key)
  const rating = data.ratings[key]
  const worn = wasWorn(data, wearOf(look, localDate()))
  const { width: w, height: h } = useWindowDimensions()
  // On a phone held sideways, a full-width picture would push everything else off the screen.
  const sideways = h < 500 && w >= 640
  const stack = w < 920 && !sideways,
    small = w < 600 || sideways,
    narrow = w < 1120
  // On the smallest phones, keep “Wear today” above the tab bar.
  const low = w < 600 && h < 620 && !sideways
  const arrow = small ? 40 : 44
  const reduced = useReducedMotion()
  const transition = useRef(new Animated.Value(1)).current
  useEffect(() => {
    if (reduced) {
      transition.setValue(1)
      return
    }
    transition.setValue(0.65)
    const animation = Animated.timing(transition, {
      toValue: 1,
      duration: 260,
      useNativeDriver: Platform.OS !== 'web',
    })
    animation.start()
    return () => animation.stop()
  }, [key, reduced, transition])
  function move(delta: number) {
    setIndex((index + delta + looks.length) % looks.length)
  }
  const swipe = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 25 && Math.abs(g.dy) < 20,
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) > 35) move(g.dx < 0 ? 1 : -1)
    },
  })
  const today = data.plan[localDate()]
  const plannedToday = !props.target && today && keyFor(today) === key
  const planned = Object.entries(data.plan).some(([d, v]) => d >= localDate() && keyFor(v) === key)
  const keep = (
    <KeepPieces
      items={items}
      pinned={pinned}
      kept={props.kept}
      toggleKeep={props.toggleKeep}
      clearKept={props.clearKept}
    />
  )
  const preferences = (
    <View style={[row, { flexWrap: 'wrap', gap: small ? 10 : 14, marginTop: small ? 12 : 17 }]}>
      <ChoiceField
        paired
        name="Occasion"
        value={data.occasion}
        list={occasions}
        icon={CalendarIcon}
        onChange={props.chooseOccasion}
      />
      <ChoiceField
        paired
        name="Style"
        value={props.style}
        list={styles}
        icon={Shirt}
        onChange={props.chooseStyle}
      />
    </View>
  )
  const plan = !props.target && (
    <Round
      icon={planned ? Check : CalendarPlus}
      label="Plan outfit"
      on={() => open('plan')}
      glyph={20}
      plain
      active={planned}
      size={42}
      style={{ marginRight: -5 }}
    />
  )
  return (
    <View
      style={{
        borderRadius: small ? 20 : 26,
        overflow: 'hidden',
        backgroundColor: 'white',
        borderWidth: 1,
        borderColor: line,
        flexDirection: stack ? 'column' : 'row',
      }}
    >
      <View
        {...swipe.panHandlers}
        style={
          stack
            ? {
                height: Math.min(
                  480,
                  (w - 32) * 0.76,
                  low ? 160 : small ? Math.max(180, h * 0.33) : Math.max(330, h * 0.4),
                ),
              }
            : sideways
              ? { width: '48%', height: Math.max(200, h - 182), borderBottomRightRadius: 20 }
              : { width: '57%', minHeight: narrow ? 420 : 454 }
        }
      >
        <Animated.View style={{ flex: 1, opacity: transition }}>
          <Collage items={items} onItem={onItem} tint={index} style={{ flex: 1 }} />
        </Animated.View>
        <OutfitCardButton
          source={{ items, occasion: look.occasion, sample: items.some((p) => !isPersonal(p)) }}
          inset={small ? 9 : 18}
        />
        {looks.length > 1 && (
          <>
            <View
              style={{ position: 'absolute', top: '50%', marginTop: -arrow / 2, left: small ? 9 : 21 }}
            >
              <Round
                label="Previous look"
                icon={ChevronLeft}
                on={() => move(-1)}
                plain
                size={arrow}
                glyph={small ? 18 : 22}
              />
            </View>
            <View
              style={{ position: 'absolute', top: '50%', marginTop: -arrow / 2, right: small ? 9 : 21 }}
            >
              <Round
                label="Next look"
                icon={ChevronRight}
                on={() => move(1)}
                plain
                size={arrow}
                glyph={small ? 18 : 22}
              />
            </View>
            <View
              style={[
                row,
                center,
                {
                  position: 'absolute',
                  bottom: small ? 4 : 12,
                  alignSelf: 'center',
                  ...((w < 475 || sideways) && { right: 9 }),
                },
              ]}
            >
              {looks.map((_, i) => (
                <Tap
                  key={i}
                  label={'Show look ' + (i + 1)}
                  selected={index === i}
                  on={() => setIndex(i)}
                  style={[center, { width: w < 365 || sideways ? 27 : 32, height: 40 }]}
                >
                  <View
                    style={{
                      width: index === i ? 19 : 7,
                      height: 7,
                      borderRadius: 12,
                      backgroundColor: index === i ? ink : '#c8c3d6',
                    }}
                  />
                </Tap>
              ))}
            </View>
          </>
        )}
        <Tap
          label={`View ${items.length} ${items.length === 1 ? 'piece' : 'pieces'}`}
          on={() => open('look')}
          style={[
            row,
            {
              position: 'absolute',
              bottom: small ? 5 : 12,
              left: small ? 12 : 22,
              borderRadius: 30,
              gap: 6,
              backgroundColor: '#ffffffeb',
              paddingHorizontal: small ? 7 : 10,
              height: 40,
            },
          ]}
        >
          <Layers3 size={small ? 14 : 16} color={ink} strokeWidth={1.7} />
          <T f="m" size={small ? 12 : 13}>
            {items.length} {items.length === 1 ? 'piece' : 'pieces'}
          </T>
        </Tap>
      </View>
      <View
        style={{
          flexGrow: 1,
          flexBasis: stack ? 'auto' : 0,
          justifyContent: sideways ? 'flex-start' : 'center',
          paddingHorizontal: small ? 16 : narrow ? 26 : 36,
          paddingVertical: low ? 11 : small ? 15 : narrow ? 17 : 22,
        }}
      >
        {((!small && !props.target) || pinned || plannedToday) && (
          <View style={[spread, { marginBottom: small ? 7 : 6 }]}>
            <View style={[row, { gap: 8, flexShrink: 1 }]}>
              <Sparkles color={accent} fill="#e1d4ff" size={19} strokeWidth={1.8} />
              <T f="b" size={12} color={accent} lines={1} style={{ letterSpacing: 1.55, flexShrink: 1 }}>
                {pinned
                  ? 'STYLING ' + pinned.name.toUpperCase()
                  : plannedToday
                    ? 'PLANNED FOR TODAY'
                    : index === 0
                      ? 'TODAY’S PICK'
                      : 'FOR YOU'}
              </T>
              {pinned && <Round label="Unpin item" icon={X} size={38} glyph={16} on={unpin} />}
            </View>
            {!small && plan}
          </View>
        )}
        {/* Says the new outfit's name after “New look”. */}
        <View accessibilityLiveRegion="polite" style={[spread, { gap: 6 }]}>
          <T
            f="h"
            heading={2}
            size={sideways || low ? 24 : small ? (w < 365 ? 26 : 29) : narrow ? 35 : 40}
            style={{ flexShrink: 1, lineHeight: sideways || low ? 30 : small ? 36 : 49 }}
          >
            {look.title}
          </T>
          {small && plan}
        </View>
        <T
          size={small ? 14 : 16}
          color="#6a686e"
          lines={low ? 2 : undefined}
          style={{ lineHeight: small ? 20 : 24, marginTop: small ? 5 : 8 }}
        >
          {look.story}
        </T>
        {props.finish && (
          <Action
            label={props.finish.label}
            icon={Plus}
            on={props.finish.on}
            style={{ height: small ? 47 : 51, marginTop: low ? 10 : small ? 15 : 20 }}
          />
        )}
        <View
          style={[
            row,
            { gap: small ? 7 : 12, marginTop: props.finish ? 9 : low ? 10 : small ? 15 : 20 },
          ]}
        >
          {props.target && (
            <Action
              label="Plan outfit"
              caption={'Plan ' + shortDate(props.target)}
              icon={w < 415 ? undefined : CalendarPlus}
              on={() => open('plan')}
              style={{ flex: 1.26, gap: 6, height: small ? 47 : 51, paddingHorizontal: 3 }}
            />
          )}
          {props.wear && (
            <Action
              label={worn ? 'Worn today, remove from wear history' : 'Wear today'}
              caption={worn ? 'Worn today' : 'Wear today'}
              icon={worn ? Check : w < 390 ? undefined : Shirt}
              secondary={!!props.finish && !worn}
              on={props.wear}
              style={{
                flex: 1.13,
                gap: 5,
                height: small ? 47 : 51,
                paddingHorizontal: 3,
                ...(worn ? { backgroundColor: '#14624c' } : {}),
              }}
            />
          )}
          {!(props.finish && looks.length === 1) && (
            <Action
              disabled={props.generating}
              label={
                props.generating
                  ? 'Styling…'
                  : props.wear || props.target
                    ? 'New look'
                    : 'Generate outfit'
              }
              icon={w < 375 && (props.wear || props.target) ? undefined : Sparkles}
              secondary={!!(props.wear || props.target)}
              on={generate}
              style={{
                flex: 1,
                gap: 5,
                height: small ? 47 : 51,
                borderRadius: 14,
                paddingHorizontal: 3,
              }}
            />
          )}
          <Round
            icon={Heart}
            active={saved}
            fill
            label={saved ? 'Remove from saved' : 'Save outfit'}
            on={save}
            size={small ? 47 : 51}
            glyph={22}
            style={{ borderRadius: 14, borderColor: '#dedce0' }}
          />
        </View>
        {worn && props.wear && items.some((p) => !p.laundry) && (
          <Tap
            label="Send to laundry"
            hint="Choose which of these pieces need a wash"
            on={props.wash}
            style={[
              row,
              {
                gap: 9,
                minHeight: 46,
                marginTop: 12,
                paddingHorizontal: 13,
                borderRadius: 14,
                backgroundColor: lilac,
              },
            ]}
            hover={{ backgroundColor: '#e8dff8' }}
          >
            <WashingMachine size={18} color={accent} />
            <T f="m" size={14} style={{ flex: 1 }}>
              {small ? 'Need a wash?' : 'Do any of these need a wash?'}
            </T>
            <T f="s" size={14} color={accent}>
              Send to laundry
            </T>
          </Tap>
        )}
        {preferences}
        {keep}
        <View
          style={[
            spread,
            {
              borderTopWidth: 1,
              borderTopColor: line,
              marginTop: small ? 17 : 19,
              paddingTop: small ? 12 : 14,
              gap: 7,
            },
          ]}
        >
          <T size={14} color={muted} style={{ flexShrink: 1 }}>
            {rating === 1
              ? 'More looks like this'
              : rating === -1
                ? 'Fewer looks like this'
                : 'How do you like this look?'}
          </T>
          <View style={[row, { gap: 9 }]}>
            <Round
              icon={ThumbsUp}
              active={rating === 1}
              label="Like outfit"
              on={() => rate(1)}
              size={37}
              glyph={17}
            />
            <Round
              icon={ThumbsDown}
              active={rating === -1}
              label="Dislike outfit"
              on={() => rate(-1)}
              size={37}
              glyph={17}
            />
          </View>
        </View>
      </View>
    </View>
  )
}

function Garment({ item }: { item: Piece }) {
  if (item.id !== 'burgundy') return <Photo item={item} shadow />
  const shadow =
    Platform.OS === 'web' ? ({ filter: 'drop-shadow(1px 5px 4px rgba(40,22,18,.18))' } as any) : null
  return (
    <>
      <Image
        source={require('../assets/shoe-left.webp')}
        accessibilityLabel={item.name}
        resizeMode="contain"
        style={[
          {
            position: 'absolute',
            height: '70%',
            width: '84%',
            top: 0,
            left: 0,
            transform: [{ rotate: '-6deg' }],
          },
          shadow,
        ]}
      />
      <Image
        source={require('../assets/shoe-right.webp')}
        resizeMode="contain"
        style={[
          {
            position: 'absolute',
            height: '70%',
            width: '84%',
            bottom: 0,
            right: 0,
            transform: [{ rotate: '10deg' }],
          },
          shadow,
        ]}
      />
    </>
  )
}
