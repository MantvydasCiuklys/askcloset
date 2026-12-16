import { ProductImage as Image } from './ProductImage'
import React, {
  ReactNode,
  useEffect,
  useLayoutEffect,
  useState,
  useContext,
  createContext,
  useId,
} from 'react'
import {
  ActivityIndicator,
  AppState,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  StyleSheet,
  type TextStyle,
  type ViewStyle,
  type StyleProp,
  KeyboardAvoidingView,
} from 'react-native'
import { Svg, Path, Circle, G, Defs, Filter, FeColorMatrix, Image as SvgImage } from 'react-native-svg'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { tintFor } from './basicColors'
import {
  Check,
  ChevronDown,
  CloudRain,
  CloudSnow,
  Cloud,
  Sun,
  X,
  ImageOff,
  type LucideIcon,
} from 'lucide-react-native'
import { Piece, Weather } from './stylist'
import { discardInvalidPhoto, lookup, requestPhoto } from './service'
import { usePhotoVisibility } from './photoVisibility'

export const ink = '#281F31',
  muted = '#6C6770',
  paper = '#ffffff',
  accent = '#7244B3',
  orchid = '#9667DF',
  lilac = '#F1ECFC',
  line = '#e6e5e6',
  tile = '#f6f5f3'
export const row: ViewStyle = { flexDirection: 'row', alignItems: 'center' }
export const spread: ViewStyle = { ...row, justifyContent: 'space-between' }
export const center: ViewStyle = { alignItems: 'center', justifyContent: 'center' }
export const font = { r: 'Regular', m: 'Medium', s: 'Semi', b: 'Bold', h: 'Editorial', i: 'Italic' }
export function T({
  children,
  size = 15,
  color = ink,
  f = 'r',
  style,
  lines,
}: {
  children?: ReactNode
  size?: number
  color?: string
  f?: keyof typeof font
  style?: StyleProp<TextStyle>
  lines?: number
}) {
  return (
    <Text
      numberOfLines={lines}
      style={[
        {
          fontSize: size,
          color,
          fontFamily: font[f],
          letterSpacing: f === 'h' || f === 'i' ? -size * 0.043 : -size * 0.012,
          includeFontPadding: false,
        },
        style,
      ]}
    >
      {children}
    </Text>
  )
}
type Control = {
  on: () => void
  label: string
  children?: ReactNode
  style?: StyleProp<ViewStyle>
  disabled?: boolean
  hover?: ViewStyle
  selected?: boolean
}
export function Tap({ on, label, children, style, disabled, hover, selected }: Control) {
  const [over, set] = useState(false)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected }}
      aria-pressed={Platform.OS === 'web' ? selected : undefined}
      disabled={disabled}
      onHoverIn={() => set(true)}
      onHoverOut={() => set(false)}
      onPress={on}
      style={({ pressed }) => [
        Platform.OS === 'web'
          ? ({
              transition: 'background-color 140ms, opacity 140ms, transform 180ms, box-shadow 180ms',
            } as any)
          : null,
        style,
        over && !disabled ? (hover ?? { opacity: 0.72 }) : null,
        pressed && { opacity: 0.6, transform: [{ scale: 0.98 }] },
        disabled && { opacity: 0.45 },
      ]}
    >
      {children}
    </Pressable>
  )
}
export function Action({
  on,
  label,
  caption,
  icon: I,
  secondary = false,
  disabled,
  style,
  danger,
}: {
  on: () => void
  label: string
  caption?: string
  icon?: LucideIcon
  secondary?: boolean
  disabled?: boolean
  style?: StyleProp<ViewStyle>
  danger?: boolean
}) {
  const color = danger ? '#a13737' : secondary ? ink : 'white'
  return (
    <Tap
      on={on}
      label={label}
      disabled={disabled}
      style={[
        row,
        center,
        {
          gap: 9,
          height: 50,
          borderRadius: 14,
          backgroundColor: secondary ? 'white' : ink,
          borderWidth: secondary ? 1 : 0,
          borderColor: line,
          paddingHorizontal: 17,
        },
        style,
      ]}
      hover={{ backgroundColor: secondary ? tile : '#433351' }}
    >
      {I && <I size={19} color={color} strokeWidth={1.8} />}
      <T size={15} f="s" color={color} style={{ textAlign: 'center', flexShrink: 1 }}>
        {caption ?? label}
      </T>
    </Tap>
  )
}
export function Round({
  on,
  label,
  icon: I,
  size = 40,
  glyph = 19,
  style,
  active,
  fill,
  plain = false,
}: {
  on: () => void
  label: string
  icon: LucideIcon
  size?: number
  glyph?: number
  style?: StyleProp<ViewStyle>
  active?: boolean
  fill?: boolean
  plain?: boolean
}) {
  const color = active ? accent : ink
  return (
    <Tap
      label={label}
      on={on}
      selected={active}
      hover={{ backgroundColor: active ? '#e4d7f8' : '#f3f2f5' }}
      style={[
        center,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: active ? lilac : paper,
          borderWidth: plain ? 0 : 1,
          borderColor: active ? '#e1d3f6' : line,
        },
        style,
      ]}
    >
      <I size={glyph} color={color} fill={fill && active ? color : 'none'} strokeWidth={1.75} />
    </Tap>
  )
}
export function Field({
  label,
  value,
  on,
  text,
  numeric = false,
}: {
  label: string
  value: string
  on: (v: string) => void
  text?: string
  numeric?: boolean
}) {
  return (
    <View style={{ gap: 7, flexGrow: 1, flexShrink: 1 }}>
      <T size={14} f="s">
        {label}
      </T>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={on}
        placeholder={text}
        keyboardType={numeric ? 'numbers-and-punctuation' : 'default'}
        placeholderTextColor="#97949b"
        maxLength={70}
        style={{
          fontFamily: font.r,
          fontSize: 16,
          color: ink,
          borderRadius: 12,
          borderColor: '#dedde0',
          borderWidth: 1,
          height: 47,
          paddingHorizontal: 14,
        }}
      />
    </View>
  )
}
export function Tags({
  list,
  active,
  on,
}: {
  list: readonly string[]
  active: string
  on: (v: any) => void
}) {
  return (
    <View style={[row, { gap: 8, flexWrap: 'wrap' }]}>
      {list.map((name) => (
        <Tap
          key={name}
          on={() => on(name)}
          label={name}
          selected={active === name}
          style={[
            center,
            {
              paddingHorizontal: 15,
              height: 38,
              borderRadius: 30,
              borderWidth: 1,
              borderColor: active === name ? ink : line,
              backgroundColor: active === name ? ink : 'white',
            },
          ]}
        >
          <T f="m" size={14} color={active === name ? 'white' : ink}>
            {name}
          </T>
        </Tap>
      ))}
    </View>
  )
}
export function Selector({
  name,
  value,
  on,
  icon: I,
  small,
}: {
  name: string
  value: string
  on: () => void
  icon: LucideIcon
  small?: boolean
}) {
  return (
    <View style={{ flex: 1, gap: 8 }}>
      <T size={14} f="m" color="#57555b">
        {name}
      </T>
      <Tap
        on={on}
        label={name + ', ' + value}
        style={[
          spread,
          {
            height: 48,
            borderColor: '#dfdde1',
            borderWidth: 1,
            borderRadius: 13,
            paddingHorizontal: small ? 10 : 15,
            gap: 6,
          },
        ]}
        hover={{ borderColor: '#b9aacb', backgroundColor: '#fcfaff' }}
      >
        <I size={18} color={ink} strokeWidth={1.7} />
        <T lines={1} size={small ? 14 : 15} f="m" style={{ flex: 1, marginLeft: small ? 0 : 3 }}>
          {value}
        </T>
        <ChevronDown size={16} color={ink} />
      </Tap>
    </View>
  )
}
export function Choice({
  list,
  value,
  on,
}: {
  list: readonly string[]
  value: string
  on: (v: any) => void
}) {
  return (
    <View style={{ gap: 5 }}>
      {list.map((v) => (
        <Tap
          key={v}
          label={v}
          on={() => on(v)}
          hover={{ backgroundColor: tile }}
          style={[
            spread,
            { padding: 15, borderRadius: 12, backgroundColor: v === value ? lilac : 'white' },
          ]}
        >
          <T f="m" size={16}>
            {v}
          </T>
          {v === value && <Check size={18} color={accent} />}
        </Tap>
      ))}
    </View>
  )
}
const SheetScroll = createContext<{
  ref: React.RefObject<ScrollView | null>
  y: number
} | null>(null)

// A multi-step sheet shares one scroll view. Start a new step at its heading,
// then restore the list position when returning from a detail editor.
export function useSheetPage(page: string, restore = false) {
  const scroll = useContext(SheetScroll)
  const positions = React.useRef(new Map<string, number>())
  useLayoutEffect(() => {
    if (!scroll) return
    const y = restore ? (positions.current.get(page) ?? 0) : 0
    const position = () => {
      scroll.ref.current?.scrollTo({ y, animated: false })
      scroll.y = y
    }
    position()
    // SheetFooter moves into its own slot after layout. The shorter detail
    // footer can otherwise clamp a return to the last row of a long batch.
    const frame = y > 0 ? requestAnimationFrame(position) : undefined
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame)
      if (restore) positions.current.set(page, scroll.y)
    }
  }, [page, restore, scroll])
}

const FooterSlot = createContext<((node: ReactNode) => void) | undefined>(undefined)
// Let a review step own the action while keeping it reachable below a long grid.
export function SheetFooter({ children }: { children: ReactNode }) {
  const place = useContext(FooterSlot)
  useLayoutEffect(() => {
    if (!place) return
    place(children)
    return () => place(null)
  }, [place, children])
  return place ? null : <>{children}</>
}
export function Sheet({
  title,
  close,
  children,
  width = 478,
}: {
  title: string
  close: () => void
  children: ReactNode
  width?: number
}) {
  const { width: w, height: h } = useWindowDimensions()
  const [footer, setFooter] = useState<ReactNode>(null)
  const [scroll] = useState(() => ({ ref: React.createRef<ScrollView>(), y: 0 }))
  const safe = useSafeAreaInsets()
  const mobile = w < 600
  return (
    <Modal transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[
          center,
          {
            flex: 1,
            justifyContent: mobile ? 'flex-end' : 'center',
            backgroundColor: 'rgba(30,26,38,.36)',
          },
        ]}
      >
        <Pressable accessibilityLabel="Dismiss" onPress={close} style={StyleSheet.absoluteFill} />
        <View
          style={{
            width: mobile ? w : Math.min(width, w - 48),
            maxHeight: h * 0.91,
            borderRadius: 25,
            borderBottomLeftRadius: mobile ? 0 : 25,
            borderBottomRightRadius: mobile ? 0 : 25,
            backgroundColor: 'white',
            overflow: 'hidden',
          }}
        >
          <View style={[spread, { paddingTop: 22, paddingHorizontal: 24, paddingBottom: 16, gap: 10 }]}>
            <T f="h" lines={2} size={26} style={{ flexShrink: 1 }}>
              {title}
            </T>
            <Round icon={X} size={34} on={close} label="Close" plain style={{ backgroundColor: tile }} />
          </View>
          <ScrollView
            ref={scroll.ref}
            scrollEventThrottle={32}
            onScroll={(event) => {
              scroll.y = Math.max(0, event.nativeEvent.contentOffset.y)
            }}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: 24,
              paddingBottom: footer ? 12 : mobile ? 40 : 26,
              paddingTop: 4,
              gap: 18,
            }}
          >
            <SheetScroll.Provider value={scroll}>
              <FooterSlot.Provider value={setFooter}>{children}</FooterSlot.Provider>
            </SheetScroll.Provider>
          </ScrollView>
          {!!footer && (
            <View
              style={{
                paddingHorizontal: 24,
                paddingTop: 16,
                paddingBottom: 18 + (mobile ? safe.bottom : 0),
                borderTopWidth: 1,
                borderColor: line,
                backgroundColor: paper,
              }}
            >
              {footer}
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}
export function Stars({ size = 42, color = orchid }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 44 44">
      <Path
        d="M17 7C19.2 19.7 20.6 21.6 32 24C20.8 25.9 18.8 28 17 41C14.3 28.5 13.7 26.8 2 24C13.3 21.8 14.8 19.1 17 7ZM33 0Q34 9 42 10Q34.5 10.6 33 20Q31.8 11 24 10Q31.8 8.6 33 0ZM35 29Q35.7 34.8 41 35.5Q35.5 36.3 35 42Q34.2 36.1 29 35.5Q34.2 34.5 35 29Z"
        fill={color}
      />
    </Svg>
  )
}
export function Sky({ weather, size = 36 }: { weather: Weather; size?: number }) {
  if (weather.condition !== 'Partly cloudy') {
    const Icon =
      weather.condition === 'Cloudy'
        ? Cloud
        : weather.condition === 'Snowy'
          ? CloudSnow
          : weather.condition === 'Rainy'
            ? CloudRain
            : Sun
    return (
      <Icon
        size={size}
        strokeWidth={1.6}
        color={weather.condition === 'Sunny' ? '#ffae22' : '#969bb6'}
        fill={weather.condition === 'Sunny' ? '#ffcf55' : '#e2e4f4'}
      />
    )
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 42 42">
      <Circle cx="16" cy="16" r="9" fill="#ffbf3f" />
      <G stroke="#ffb226" strokeLinecap="round" strokeWidth="2.3">
        {Array.from({ length: 8 }, (_, i) => (
          <Path key={i} d="M16 1.6v3" transform={'rotate(' + i * 45 + ' 16 16)'} />
        ))}
      </G>
      <Path d="M12 37a7.5 7.5 0 1 1 1-15A11 11 0 0 1 34 23a7.05 7.05 0 0 1-.7 14Z" fill="#c6d1ed" />
      <Path
        d="M11 34a6.6 6.6 0 1 1 1.9-12.8 10.8 10.8 0 0 1 20.8 1.7C40 22.9 42 31.5 35 34Z"
        fill="#dee5f7"
      />
    </Svg>
  )
}
const assets: Record<string, number> = {
  cherry: require('../assets/shopping/cherry.webp'),
  olive: require('../assets/shopping/olive.webp'),
  bomber: require('../assets/shopping/bomber.webp'),
  boots: require('../assets/shopping/boots.webp'),
  blackbag: require('../assets/items/blackbag.webp'),
  blazer: require('../assets/items/blazer.webp'),
  breton: require('../assets/items/breton.webp'),
  burgundy: require('../assets/items/burgundy.webp'),
  butter: require('../assets/items/butter.webp'),
  cream: require('../assets/items/cream.webp'),
  dress: require('../assets/items/dress.webp'),
  glasses: require('../assets/items/glasses.webp'),
  heels: require('../assets/items/heels.webp'),
  hoops: require('../assets/items/hoops.webp'),
  jeans: require('../assets/items/jeans.webp'),
  knit: require('../assets/items/knit.webp'),
  loafers: require('../assets/items/loafers.webp'),
  pants: require('../assets/items/pants.webp'),
  redbag: require('../assets/items/redbag.webp'),
  satin: require('../assets/items/satin.webp'),
  shirt: require('../assets/items/shirt.webp'),
  sneakers: require('../assets/items/sneakers.webp'),
  suede: require('../assets/items/suede.webp'),
  tee: require('../assets/items/tee.webp'),
  tote: require('../assets/items/tote.webp'),
  trench: require('../assets/items/trench.webp'),
  utility: require('../assets/items/utility.webp'),
}
function StoredImage({ id, name }: { id: string; name: string }) {
  const [uri, setUri] = useState<string | null | undefined>(() => lookup(id))
  useEffect(() => {
    if (uri === null) {
      const retry = () => setUri(undefined)
      if (Platform.OS === 'web') {
        window.addEventListener('online', retry)
        return () => window.removeEventListener('online', retry)
      }
      const listener = AppState.addEventListener('change', (state) => {
        if (state === 'active') retry()
      })
      return () => listener.remove()
    }
    if (uri) return
    let mounted = true
    const request = requestPhoto(id)
    request.promise.then(
      (src) => {
        if (mounted) setUri(src)
      },
      () => {
        if (mounted) setUri(null)
      },
    )
    return () => {
      mounted = false
      request.release()
    }
  }, [id, uri])
  if (uri === null)
    return (
      <View accessible accessibilityRole="image" accessibilityLabel={name + ' photo unavailable'}>
        <ImageOff size={20} color={muted} />
      </View>
    )
  if (!uri) return <ActivityIndicator color={accent} />
  const invalid = () => {
    discardInvalidPhoto(id, uri)
    setUri(null)
  }
  // RN Web duplicates a data URL into an image loader, a CSS background
  // and a hidden image. Let the browser render a single decoded image.
  if (Platform.OS === 'web')
    return (
      <img
        src={uri}
        alt={name}
        decoding="async"
        draggable={false}
        onError={invalid}
        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
      />
    )
  return (
    <Image
      source={{ uri }}
      accessibilityLabel={name}
      resizeMode="contain"
      onError={invalid}
      style={{ width: '100%', height: '100%' }}
    />
  )
}

function StoredPhoto({ id, name, frame }: { id: string; name: string; frame: StyleProp<ViewStyle> }) {
  const { ref, visible } = usePhotoVisibility()
  return (
    <View ref={ref} style={[frame, center]}>
      {visible && <StoredImage key={id} id={id} name={name} />}
    </View>
  )
}

export function Photo({ item, style, shadow = false }: { item: Piece; style?: any; shadow?: boolean }) {
  const filterId = 'cloth' + useId().replace(/[^a-z0-9]/gi, '')
  const id = item.photo
  const source = assets[item.template ?? item.id]
  const tint = !id && item.template && tintFor(item.template, item.color)
  const frame = [
    { width: '100%' as const, height: '100%' as const },
    Platform.OS === 'web' && shadow
      ? ({ filter: 'drop-shadow(1px 5px 5px rgba(40,22,18,.14))' } as any)
      : null,
    style,
  ]
  if (id && !id.startsWith('data:')) return <StoredPhoto id={id} name={item.name} frame={frame} />
  if (tint && source)
    return (
      <View style={frame} accessible accessibilityRole="image" accessibilityLabel={item.name}>
        <Svg width="100%" height="100%">
          <Defs>
            <Filter
              id={filterId}
              {...(Platform.OS === 'web' ? { colorInterpolationFilters: 'sRGB' } : {})}
            >
              <FeColorMatrix type="matrix" values={tint.join(' ')} />
            </Filter>
          </Defs>
          <SvgImage
            href={source}
            width="100%"
            height="100%"
            preserveAspectRatio="xMidYMid meet"
            filter={'url(#' + filterId + ')'}
          />
        </Svg>
      </View>
    )
  return (
    <Image
      source={id ? { uri: id } : source}
      accessibilityLabel={item.name}
      resizeMode="contain"
      style={frame}
    />
  )
}
