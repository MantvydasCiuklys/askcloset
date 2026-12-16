import React, { useLayoutEffect, useRef, useState } from 'react'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Image, View, useWindowDimensions } from 'react-native'
import {
  ArrowLeft,
  Box,
  Camera,
  ChevronLeft,
  ChevronRight,
  Grid2X2,
  ShieldCheck,
} from 'lucide-react-native'
import {
  Action,
  Round,
  SheetFooter,
  T,
  Tap,
  accent,
  center,
  line,
  muted,
  row,
  spread,
  tile,
  useSheetPage,
} from './ui'
import { frameCount } from './videoFrames'

export function VideoPrivacy({
  live,
  review,
  canUseFrame,
  disabled,
  unchanged,
}: {
  unchanged?: boolean
  live?: boolean
  review?: () => void
  canUseFrame?: boolean
  disabled?: boolean
}) {
  const compact = useWindowDimensions().height < 700
  if (!review)
    return (
      <View style={[row, { alignItems: 'flex-start', gap: 7 }]}>
        <ShieldCheck color={muted} size={17} />
        <T color={muted} size={13} style={{ flex: 1, lineHeight: 18 }}>
          Video stays on this device. Only {frameCount} stills are sent when you tap Create 3D model.
        </T>
      </View>
    )
  return (
    <View style={{ gap: 3 }}>
      <Tap
        label={'Review all ' + frameCount + ' frames'}
        on={review}
        disabled={disabled}
        style={[row, { gap: 6, minHeight: 32, alignSelf: 'flex-start' }]}
      >
        <Grid2X2 size={16} color={accent} />
        <T size={14} color={accent} f="s">
          Review all {frameCount} frames
        </T>
      </Tap>
      <T color={muted} size={13} style={{ lineHeight: 18 }}>
        {unchanged ? (
          'No changes. Nothing will be sent again.'
        ) : canUseFrame ? (
          <>3D sends all {frameCount} frames. Review to pick just one photo.</>
        ) : compact ? (
          <>Creating a model sends {frameCount} frames.</>
        ) : (
          <>
            {live ? 'No audio recorded.' : 'Video stays here.'} Tapping Create 3D model sends all{' '}
            {frameCount} frames.
          </>
        )}
      </T>
    </View>
  )
}

// Users can inspect the precise downscaled JPEGs that would be sent, even
// between the five timing cues. Opening this screen never contacts the API.
export function ScanFrames({
  frames,
  initial = 0,
  onPhoto,
  back,
  create,
  unchanged,
}: {
  unchanged?: boolean
  frames: string[]
  initial?: number
  onPhoto?: (index: number) => void
  back: () => void
  create: () => void
}) {
  const { height, width } = useWindowDimensions()
  const [index, show] = useState(initial)
  const columns = width < 360 ? 5 : 6
  const single = !unchanged && !!onPhoto
  const { bottom } = useSafeAreaInsets()
  const available = height * 0.91 - (width < 600 ? bottom : 0)
  const split = width >= 520 && height < 540
  const compact = split || available < (columns === 5 ? 660 : 596)
  const reserve = compact ? 405 : (columns === 5 ? 515 : 488) + (single ? 45 : 0)
  const preview = split
    ? Math.max(74, Math.min(180, height * 0.91 - 220))
    : Math.max(95, Math.min(334, available - reserve))
  // Keep the chosen frame visible while navigating on a short phone.
  // The filmstrip scrolls independently of the preview and actions.
  useSheetPage('frames')
  const strip = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const rail = strip.current
    const selected = rail?.children[index] as HTMLElement | undefined
    if (rail && selected)
      rail.scrollLeft = selected.offsetLeft + (selected.offsetWidth - rail.clientWidth) / 2
  }, [compact, width, height, index])
  const thumbnails = frames.map((uri, i) => (
    <Tap
      key={i}
      label={'Show frame ' + (i + 1)}
      selected={index === i}
      on={() => show(i)}
      style={{ padding: 3, width: compact ? 52 : ((100 / columns + '%') as `${number}%`) }}
    >
      <View
        style={{
          borderRadius: 9,
          overflow: 'hidden',
          borderWidth: 2,
          borderColor: index === i ? accent : line,
          backgroundColor: tile,
        }}
      >
        <Image
          source={{ uri }}
          resizeMode="contain"
          style={{ width: '100%', height: split ? 36 : height < 720 ? 42 : 60 }}
        />
      </View>
    </Tap>
  ))
  const viewer = (
    <View style={{ gap: split ? 4 : compact ? 7 : 12, flex: split ? 1 : undefined }}>
      <View style={spread}>
        <Tap label="Back to turn" on={back} style={[row, { minHeight: split ? 32 : 36, gap: 5 }]}>
          <ArrowLeft size={16} color={accent} />
          <T f="s" size={14} color={accent}>
            Back to turn
          </T>
        </Tap>
        <View accessibilityLiveRegion="polite">
          <T f="m" size={14}>
            Frame {index + 1} of {frames.length}
          </T>
        </View>
      </View>
      <View
        style={[
          row,
          center,
          { gap: 6, backgroundColor: tile, borderRadius: 15, padding: split ? 3 : 7 },
        ]}
      >
        <Round
          label="Previous frame"
          icon={ChevronLeft}
          glyph={18}
          size={compact ? 40 : 36}
          on={() => show((index + frames.length - 1) % frames.length)}
        />
        <Image
          source={{ uri: frames[index] }}
          resizeMode="contain"
          accessibilityLabel={'Frame ' + (index + 1)}
          style={{
            flex: 1,
            height: preview,
          }}
        />
        <Round
          label="Next frame"
          icon={ChevronRight}
          glyph={18}
          size={compact ? 40 : 36}
          on={() => show((index + 1) % frames.length)}
        />
      </View>

      {compact ? (
        <div
          ref={strip}
          style={{
            display: 'flex',
            position: 'relative',
            overflowX: 'auto',
            scrollbarWidth: 'none',
            marginInline: -3,
          }}
        >
          {thumbnails}
        </div>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3 }}>
          {thumbnails}
        </View>
      )}
    </View>
  )
  const actions = (
    <View style={{ gap: single ? 5 : 12, flex: split ? 1 : undefined }}>
      <T size={compact ? 13 : 14} style={{ lineHeight: compact ? 18 : 20 }} color={muted}>
        {unchanged ? (
          'These are the frames used to create your model.'
        ) : (
          <>Check for people or personal details. Creating a model sends all {frames.length} frames.</>
        )}
      </T>
      <Action label={unchanged ? 'Back to 3D model' : 'Create 3D model'} icon={Box} on={create} />
      {single && (
        <Tap
          label={'Send only frame ' + (index + 1) + ' as a photo'}
          on={() => onPhoto(index)}
          style={[row, center, { minHeight: 44, gap: 7 }]}
        >
          <Camera color={accent} size={17} />
          <T color={accent} f="s" size={14}>
            Send only frame {index + 1} as a photo
          </T>
        </Tap>
      )}
    </View>
  )
  if (split)
    return (
      <View style={[row, { gap: 16 }]}>
        {viewer}
        {actions}
      </View>
    )
  return (
    <>
      {viewer}
      <SheetFooter>{actions}</SheetFooter>
    </>
  )
}
