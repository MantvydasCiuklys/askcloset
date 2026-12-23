import { Dialog } from './Dialog'
import { ProductImage as Image } from './ProductImage'
import React, {
  ReactNode,
  useCallback,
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
  Keyboard,
  KeyboardAvoidingView,
} from 'react-native'
import { Svg, Path, Circle, G, Defs, Filter, FeColorMatrix, Image as SvgImage } from 'react-native-svg'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useReducedMotion } from './motion'
import { useStepFocus } from './sheetStep'
import { useSheetKeyboard } from './useSheetKeyboard'
import { fieldKeyboard, type NumericField } from './fieldKeyboard'
import { useSheetViewport } from './sheetViewport'
import { trackPickerSheet } from './pickerRecovery'
import { DismissContext, type DismissGuard } from './sheetDismiss'
export { useSheetDismiss, useUnsavedSheet } from './sheetDismiss'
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
import { assets } from './garmentAssets'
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
// A line never starts with the dot that separates two details.
export function T({
  children,
  size = 15,
  color = ink,
  f = 'r',
  style,
  lines,
  heading,
}: {
  children?: ReactNode
  size?: number
  color?: string
  f?: keyof typeof font
  style?: StyleProp<TextStyle>
  lines?: number
  // Page and sheet titles are true. Sections below them pass their level.
  heading?: boolean | 2 | 3
}) {
  return (
    <Text
      accessibilityRole={heading ? 'header' : undefined}
      {...(Platform.OS === 'web' && typeof heading === 'number' && { 'aria-level': heading })}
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
      {typeof children === 'string' ? children.replaceAll(' · ', '\u00a0· ') : children}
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
  ref?: React.Ref<React.ElementRef<typeof Pressable>>
  hitSlop?: number
  hint?: string
  describedBy?: string
}
export function Tap({
  on,
  label,
  children,
  style,
  disabled,
  hover,
  selected,
  hitSlop,
  hint,
  describedBy,
  ref,
}: Control) {
  const [over, set] = useState(false)
  // The web renderer drops accessibility hints, so give screen readers the text directly.
  const describe = useCallback(
    (node: React.ElementRef<typeof Pressable> | null) => {
      if (Platform.OS !== 'web' || !node) return
      const button = node as unknown as HTMLElement
      if (hint) button.setAttribute('aria-description', hint)
      else button.removeAttribute('aria-description')
    },
    [hint],
  )
  const attach = useCallback(
    (node: React.ElementRef<typeof Pressable> | null) => {
      describe(node)
      if (typeof ref === 'function') return ref(node)
      if (ref) ref.current = node
    },
    [describe, ref],
  )
  return (
    <Pressable
      ref={attach}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      aria-describedby={describedBy}
      hitSlop={hitSlop}
      accessibilityState={{ disabled, selected: Platform.OS === 'web' ? undefined : selected }}
      aria-pressed={Platform.OS === 'web' ? selected : undefined}
      disabled={disabled}
      onHoverIn={() => set(true)}
      onHoverOut={() => set(false)}
      onPress={on}
      style={({ pressed }) => [
        Platform.OS === 'web'
          ? ({
              transition:
                'background-color 140ms, filter 140ms, opacity 140ms, transform 180ms, box-shadow 180ms',
            } as any)
          : null,
        style,
        over && !disabled
          ? (hover ?? (Platform.OS === 'web' ? { filter: 'brightness(0.9)' } : { opacity: 0.9 }))
          : null,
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
  ref,
  label,
  hint,
  caption,
  icon: I,
  secondary = false,
  disabled,
  style,
  danger,
}: {
  on: () => void
  ref?: Control['ref']
  hint?: string
  label: string
  caption?: string
  icon?: LucideIcon
  secondary?: boolean
  disabled?: boolean
  style?: StyleProp<ViewStyle>
  danger?: boolean
}) {
  const color = secondary ? (danger ? '#a13737' : ink) : 'white'
  // Custom heights are the minimum touch area. Let long copy or larger
  // system text wrap naturally instead of clipping the second line.
  const { height = 50, ...override } = StyleSheet.flatten(style) ?? {}
  return (
    <Tap
      on={on}
      ref={ref}
      label={label}
      hint={hint}
      disabled={disabled}
      style={[
        row,
        center,
        {
          gap: 9,
          minHeight: height,
          paddingVertical: 5,
          borderRadius: 14,
          backgroundColor: secondary ? 'white' : danger ? '#9a303e' : ink,
          borderWidth: secondary ? 1 : 0,
          borderColor: line,
          paddingHorizontal: 17,
        },
        override,
      ]}
      hover={{
        backgroundColor: secondary ? (danger ? '#fff1f1' : tile) : danger ? '#842837' : '#433351',
      }}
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
  disabled,
}: {
  on: () => void
  label: string
  icon: LucideIcon
  disabled?: boolean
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
      disabled={disabled}
      hitSlop={Math.max(0, (44 - size) / 2)}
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
  submit,
  maxLength = 70,
}: {
  label: string
  value: string
  on: (v: string) => void
  text?: string
  numeric?: NumericField
  submit?: () => void
  maxLength?: number
}) {
  const [focused, focus] = useState(false)
  return (
    <View style={{ gap: 7, flexGrow: 1, flexShrink: 1 }}>
      <T size={14} f="s">
        {label}
      </T>
      <TextInput
        {...(Platform.OS === 'web' && { dataSet: { focusBorder: 'true' } })}
        accessibilityLabel={label}
        value={value}
        onChangeText={on}
        placeholder={text}
        keyboardType={fieldKeyboard(numeric, Platform.OS)}
        placeholderTextColor={muted}
        selectionColor={accent}
        maxLength={maxLength}
        onFocus={() => focus(true)}
        onBlur={() => focus(false)}
        onSubmitEditing={submit}
        returnKeyType={submit ? 'done' : undefined}
        style={{
          fontFamily: font.r,
          fontSize: 16,
          color: ink,
          borderRadius: 12,
          backgroundColor: paper,
          borderColor: focused ? accent : '#d7d4da',
          borderWidth: focused ? 2 : 1,
          minHeight: 48,
          paddingVertical: focused ? 9 : 10,
          paddingHorizontal: focused ? 13 : 14,
          ...(Platform.OS === 'web' && { outlineWidth: 0 }),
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
              minHeight: 42,
              paddingVertical: 6,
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
          selected={v === value}
          hover={{ backgroundColor: v === value ? '#e8dff8' : tile }}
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
  resize: (width?: number) => void
  y: number
} | null>(null)

// Let just the active step expand on a tablet. A detail editor that replaces
// a multi-column review inherits the original sheet width again.
export function useSheetWidth(width?: number) {
  const scroll = useContext(SheetScroll)
  useLayoutEffect(() => {
    if (!scroll || !width) return
    scroll.resize(width)
    return () => scroll.resize()
  }, [scroll, width])
}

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

// Place this first in each branch when several pages share an open sheet.
// A filter or an inline editor can still use useSheetPage without moving focus.
export function SheetStep({ page, restore = false }: { page: string; restore?: boolean }) {
  useSheetPage(page, restore)
  const scroll = useContext(SheetScroll)
  useStepFocus(scroll, page, restore)
  return null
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
// iPhone modals otherwise request portrait even when the app allows rotation.
export const dialogOrientation: Pick<
  React.ComponentProps<typeof Dialog>,
  'supportedOrientations'
> = Platform.OS === 'ios'
  ? { supportedOrientations: ['portrait', 'portrait-upside-down', 'landscape'] }
  : {}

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
  const [stepWidth, resize] = useState<number>()
  const [scroll] = useState(() => ({ ref: React.createRef<ScrollView>(), y: 0, resize }))
  const { compact, hideFooter, footerRef, reveal } = useSheetKeyboard(scroll, w, h)
  const safe = useSafeAreaInsets()
  const mobile = w < 600
  const pad = w < 360 ? 16 : mobile ? 20 : 24
  const viewport = useSheetViewport(h)
  const height = h - viewport.top - viewport.bottom
  const short = height < 510
  // Names people wrote can be long, and a sheet is where they should be readable in full.
  const long = typeof title === 'string' && title.length > 40
  const reduced = useReducedMotion()
  const bottom = mobile && !compact && !viewport.bottom ? safe.bottom : 0
  const gap = short ? 8 : 24
  const topMargin = Math.max(safe.top - viewport.top, gap)
  const bottomMargin = mobile || compact ? 0 : Math.max(safe.bottom - viewport.bottom, gap)
  const usableWidth = Math.max(0, w - safe.left - safe.right)
  const [confirmation, confirm] = useState<DismissGuard['draft']>()
  const [guard] = useState<DismissGuard>(() => ({ confirm }))
  useLayoutEffect(() => {
    if (Platform.OS === 'android') return trackPickerSheet()
  }, [])
  function requestClose() {
    if (confirmation) return confirm(undefined)
    if (guard.back) return guard.back()
    if (guard.draft) return confirm(guard.draft)
    close()
  }
  return (
    <Dialog
      {...dialogOrientation}
      transparent
      accessibilityLabel={title}
      // RN Web activates the dialog only after its built-in fade ends.
      // Animate the panel itself so Escape belongs to the top sheet immediately.
      animationType={Platform.OS === 'web' || reduced ? 'none' : 'fade'}
      onRequestClose={requestClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[
          center,
          {
            flex: 1,
            justifyContent: mobile ? 'flex-end' : 'center',
            paddingLeft: safe.left,
            paddingRight: safe.right,
            paddingTop: viewport.top,
            paddingBottom: viewport.bottom,
            backgroundColor: 'rgba(28,19,39,.4)',
          },
        ]}
      >
        {Platform.OS === 'web' ? (
          // A focusable backdrop becomes the dialog's first tab stop in RN Web.
          <div aria-hidden="true" style={{ position: 'absolute', inset: 0 }} onClick={requestClose} />
        ) : (
          <Pressable accessible={false} onPress={requestClose} style={StyleSheet.absoluteFill} />
        )}
        <View
          {...(Platform.OS === 'web' && { dataSet: { sheet: 'true' } })}
          accessibilityViewIsModal
          onAccessibilityEscape={requestClose}
          onFocus={reveal}
          style={{
            width: mobile ? usableWidth : Math.min(stepWidth ?? width, usableWidth - 48),
            flexShrink: 1,
            paddingRight: compact ? 56 : 0,
            maxHeight: Math.max(0, height - topMargin - bottomMargin),
            // The iOS keyboard shortens the parent after maxHeight was calculated.
            // Retain the safe top inset even for a bottom-aligned phone sheet.
            ...((!mobile || Platform.OS !== 'web') && {
              marginTop: topMargin,
              marginBottom: bottomMargin,
            }),
            borderRadius: 25,
            borderBottomLeftRadius: mobile ? 0 : 25,
            borderBottomRightRadius: mobile ? 0 : 25,
            backgroundColor: 'white',
            overflow: 'hidden',
          }}
        >
          {compact ? (
            <Round
              icon={ChevronDown}
              label="Hide keyboard"
              on={Keyboard.dismiss}
              size={44}
              plain
              style={{ position: 'absolute', right: 6, top: 6, backgroundColor: tile }}
            />
          ) : (
            <View
              style={[
                spread,
                {
                  paddingTop: short ? 8 : mobile ? 15 : 19,
                  paddingHorizontal: pad,
                  paddingBottom: short ? 6 : 12,
                  gap: 10,
                },
              ]}
            >
              <T
                heading
                f="h"
                lines={long ? 4 : 2}
                size={long ? 20 : short || w < 360 ? 22 : mobile ? 24 : 27}
                style={{ flexShrink: 1 }}
              >
                {title}
              </T>
              <Round
                icon={X}
                size={short ? 40 : 44}
                on={requestClose}
                label="Close"
                plain
                style={{ backgroundColor: tile }}
              />
            </View>
          )}
          <ScrollView
            ref={scroll.ref}
            onLayout={reveal}
            scrollEventThrottle={32}
            onScroll={(event) => {
              scroll.y = Math.max(0, event.nativeEvent.contentOffset.y)
            }}
            keyboardShouldPersistTaps="handled"
            // The web version of on-drag also reacts when the browser scrolls a field into
            // view, and would close the keyboard that was just opened.
            keyboardDismissMode={
              Platform.OS === 'web' ? 'none' : Platform.OS === 'ios' ? 'interactive' : 'on-drag'
            }
            automaticallyAdjustKeyboardInsets={false}
            contentContainerStyle={{
              paddingHorizontal: pad,
              paddingBottom: footer ? 14 : bottom + (short ? 14 : 24),
              ...(compact && { paddingRight: 4 }),
              paddingTop: 4,
              gap: short ? 13 : 18,
            }}
          >
            <SheetScroll.Provider value={scroll}>
              <DismissContext.Provider value={guard}>
                <FooterSlot.Provider value={setFooter}>{children}</FooterSlot.Provider>
              </DismissContext.Provider>
            </SheetScroll.Provider>
          </ScrollView>
          {!!footer && (
            <View
              ref={footerRef}
              style={{
                paddingHorizontal: pad,
                ...(compact && { paddingRight: 4 }),
                ...(hideFooter && { display: 'none' }),
                paddingTop: short ? 8 : 14,
                paddingBottom: (short ? 8 : 16) + bottom,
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
      {confirmation && (
        <Sheet title="Discard changes?" close={() => confirm(undefined)} width={408}>
          <T color={muted} style={{ lineHeight: 22 }}>
            You’ll lose {confirmation.what}. Your saved wardrobe will stay as it is.
          </T>
          <Action label="Keep editing" on={() => confirm(undefined)} />
          <Action
            label="Discard changes"
            secondary
            danger
            on={() => {
              confirm(undefined)
              if (confirmation.discard) confirmation.discard()
              else close()
            }}
          />
        </Sheet>
      )}
    </Dialog>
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
type StoredImageProps = { id: string; name: string; size?: 'thumb' }
function StoredImage({ id, name, size }: StoredImageProps) {
  const [uri, setUri] = useState<string | null | undefined>(() => lookup(id, size))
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
    const request = requestPhoto(id, size)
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
  }, [id, size, uri])
  if (uri === null)
    return (
      <View accessible accessibilityRole="image" accessibilityLabel={name + ' photo unavailable'}>
        <ImageOff size={20} color={muted} />
      </View>
    )
  if (!uri) return <ActivityIndicator color={accent} />
  const invalid = () => {
    discardInvalidPhoto(id, uri, size)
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

function StoredPhoto({ id, name, frame, size }: StoredImageProps & { frame: StyleProp<ViewStyle> }) {
  const { ref, visible } = usePhotoVisibility()
  return (
    <View ref={ref} style={[frame, center]}>
      {visible && <StoredImage key={(size ?? 'full') + id} id={id} name={name} size={size} />}
    </View>
  )
}

// Only opt in for small grid and strip tiles. Detail views, editing and
// full-size outfit boards always ask for the original photo.
export function Photo({
  item,
  style,
  shadow = false,
  thumbnail = false,
}: {
  item: Piece
  style?: StyleProp<ViewStyle>
  shadow?: boolean
  thumbnail?: boolean
}) {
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
  if (id && !id.startsWith('data:'))
    return <StoredPhoto id={id} name={item.name} frame={frame} size={thumbnail ? 'thumb' : undefined} />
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
