import React, { useEffect, useRef, useState } from 'react'
import {
  Image,
  Platform,
  StyleSheet,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type ViewStyle,
} from 'react-native'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Maximize2,
  Minimize2,
  RotateCcw,
  RotateCw,
  ScanLine,
} from 'lucide-react-native'
import { reanalyzeCrop, type Capture } from './capture'
import {
  adjustCrop,
  fitPhoto,
  fullPhoto,
  scaleCrop,
  rotateBounds,
  type Bounds,
  type Grip,
  type Size,
} from './cropGeometry'
import { Action, Round, SheetFooter, T, Tap, accent, center, line, muted, row, spread, tile } from './ui'

type Props = {
  source: Capture & { size: Size }
  done: (photo: Capture) => void
  cancel: () => void
}

const grips = ['nw', 'ne', 'sw', 'se'] as const
const shade = 'rgba(24,14,39,.50)'
const webDrag = (cursor: string): ViewStyle =>
  Platform.OS === 'web' ? ({ cursor, touchAction: 'none', userSelect: 'none' } as ViewStyle) : {}

export function Crop({ source, done, cancel }: Props) {
  const { height } = useWindowDimensions()
  const [width, setWidth] = useState(0)
  const [turns, rotate] = useState(source.crop?.turns ?? 0)
  const [bounds, select] = useState<Bounds>(() => rotateBounds(source.crop?.bounds ?? fullPhoto, turns))
  const [pending, setPending] = useState(false)
  const [error, warn] = useState('')
  const active = useRef(true)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])
  const stage = Math.min(358, Math.max(180, height * (height < 720 ? 0.34 : 0.38)))
  const size = turns % 2 ? { width: source.size.height, height: source.size.width } : source.size
  const frame = fitPhoto(size, { width: Math.max(width - 44, 1), height: stage - 44 })
  const picture = turns % 2 ? { width: frame.height, height: frame.width } : frame
  const left = frame.width * bounds.left,
    top = frame.height * bounds.top
  const right = frame.width * bounds.right,
    bottom = frame.height * bounds.bottom
  const drag = useRef<{ start: Bounds; x: number; y: number; grip: Grip } | null>(null)

  function move(event: GestureResponderEvent) {
    const from = drag.current
    if (!from || pending) return
    const { pageX, pageY } = event.nativeEvent
    select(adjustCrop(from.start, from.grip, pageX - from.x, pageY - from.y, frame))
  }
  function dragProps(grip: Grip) {
    return {
      onStartShouldSetResponder: () => !pending,
      onResponderGrant: (e: GestureResponderEvent) => {
        drag.current = { grip, start: bounds, x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }
      },
      onResponderMove: move,
      onResponderTerminationRequest: () => false,
      onResponderRelease: () => {
        drag.current = null
      },
      onResponderTerminate: () => {
        drag.current = null
      },
    }
  }
  const full = bounds.left === 0 && bounds.top === 0 && bounds.right === 1 && bounds.bottom === 1
  async function submit(manual = false) {
    if (pending) return
    if (source.cutoutOnly && full) {
      warn('Frame a single garment first. Keep faces outside the crop.')
      return
    }
    setPending(true)
    warn('')
    try {
      const result = await reanalyzeCrop(source, rotateBounds(bounds, -turns), manual, turns)
      if (active.current) done(result)
    } catch {
      if (active.current) {
        warn('We couldn’t identify that area. Adjust the frame or cancel to go back.')
        setPending(false)
      }
    }
  }
  function nudge(x: number, y: number) {
    select(adjustCrop(bounds, 'move', x * frame.width * 0.04, y * frame.height * 0.04, frame))
  }
  const keySize = width < 316 ? 36 : 42
  return (
    <View style={{ gap: 14 }}>
      <View style={spread}>
        <T size={17} f="s">
          Frame one item
        </T>
        <View style={[row, { gap: width < 330 ? 8 : 18 }]}>
          <Tap
            label="Rotate photo clockwise"
            disabled={pending}
            on={() => {
              drag.current = null
              select(rotateBounds(bounds, 1))
              rotate((turns + 1) % 4)
              warn('')
            }}
            style={[row, { gap: 5, minHeight: 40, paddingHorizontal: 4 }]}
          >
            <RotateCw size={17} color={accent} />
            <T f="m" size={14} color={accent}>
              Rotate
            </T>
          </Tap>
          <Tap
            label="Reset crop"
            disabled={pending}
            on={() => {
              rotate(0)
              select(fullPhoto)
              warn('')
            }}
            style={[row, { gap: 6, minHeight: 36 }]}
          >
            {width >= 330 && <RotateCcw size={16} color={accent} />}
            <T f="m" size={14} color={accent}>
              Reset
            </T>
          </Tap>
        </View>
      </View>
      <T size={14} color={muted} style={{ lineHeight: 20, marginTop: -9 }}>
        Drag the corners to resize and the center to move.
        {source.cutoutOnly ? ' Keep faces outside the crop.' : ' We’ll suggest new details.'}
      </T>
      <View
        style={[center, { backgroundColor: tile, height: stage, borderRadius: 17, overflow: 'hidden' }]}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      >
        {width > 0 && (
          <View style={{ width: frame.width + 44, height: frame.height + 44 }}>
            <Image
              source={{ uri: source.original }}
              resizeMode="stretch"
              style={{
                ...picture,
                position: 'absolute',
                top: 22 + (frame.height - picture.height) / 2,
                left: 22 + (frame.width - picture.width) / 2,
                transform: [{ rotate: turns * 90 + 'deg' }],
              }}
              accessibilityLabel="Original photo"
            />
            <View pointerEvents="none" style={{ ...frame, position: 'absolute', top: 22, left: 22 }}>
              <View style={[styles.shade, { top: 0, left: 0, right: 0, height: top }]} />
              <View style={[styles.shade, { top: bottom, left: 0, right: 0, bottom: 0 }]} />
              <View style={[styles.shade, { top, left: 0, width: left, height: bottom - top }]} />
              <View style={[styles.shade, { top, left: right, right: 0, height: bottom - top }]} />
            </View>
            <View
              {...dragProps('move')}
              testID="crop-frame"
              style={[
                {
                  position: 'absolute',
                  top: top + 22,
                  left: left + 22,
                  width: right - left,
                  height: bottom - top,
                  borderWidth: 2,
                  borderColor: accent,
                },
                webDrag('move'),
              ]}
            >
              <View
                pointerEvents="none"
                style={[StyleSheet.absoluteFill, { borderWidth: 1, borderColor: 'white' }]}
              >
                {(['33.33%', '66.67%'] as const).map((offset) => (
                  <React.Fragment key={offset}>
                    <View style={[styles.guide, { left: offset, width: 1, height: '100%' }]} />
                    <View style={[styles.guide, { top: offset, height: 1, width: '100%' }]} />
                  </React.Fragment>
                ))}
              </View>
            </View>
            {grips.map((grip) => (
              <View
                key={grip}
                testID={'crop-' + grip}
                {...dragProps(grip)}
                style={[
                  center,
                  styles.handle,
                  webDrag(grip + '-resize'),
                  {
                    left: grip.endsWith('w') ? left : right,
                    top: grip.startsWith('n') ? top : bottom,
                  },
                ]}
              >
                <View pointerEvents="none" style={styles.dot} />
              </View>
            ))}
          </View>
        )}
      </View>
      {pending ? (
        <T color={accent} f="m" style={{ textAlign: 'center' }}>
          Identifying your selection…
        </T>
      ) : (
        <View style={spread}>
          <Round
            icon={Minimize2}
            size={keySize}
            label="Shrink crop"
            on={() => select(scaleCrop(bounds, true, frame))}
          />
          <Round
            icon={Maximize2}
            size={keySize}
            label="Expand crop"
            on={() => select(scaleCrop(bounds, false, frame))}
          />
          <View style={{ width: 1, height: 23, backgroundColor: line }} />
          <Round icon={ArrowLeft} size={keySize} label="Move crop left" on={() => nudge(-1, 0)} />
          <Round icon={ArrowUp} size={keySize} label="Move crop up" on={() => nudge(0, -1)} />
          <Round icon={ArrowDown} size={keySize} label="Move crop down" on={() => nudge(0, 1)} />
          <Round icon={ArrowRight} size={keySize} label="Move crop right" on={() => nudge(1, 0)} />
        </View>
      )}
      <SheetFooter>
        {!!error && !pending && (
          <View style={{ marginBottom: 8 }}>
            <T color="#904530" size={14} style={{ lineHeight: 20 }}>
              {error}
            </T>
            {!source.cutoutOnly && !full && (
              <Tap
                label="Use crop without detection"
                on={() => submit(true)}
                style={[center, { minHeight: 42 }]}
              >
                <T size={14} color={accent} f="s">
                  Use crop and enter details
                </T>
              </Tap>
            )}
          </View>
        )}
        <Action
          icon={ScanLine}
          disabled={pending || !width}
          on={() => submit()}
          label="Reanalyze crop"
        />
        <Tap
          label="Cancel crop"
          on={() => {
            active.current = false
            cancel()
          }}
          style={[center, { minHeight: 36 }]}
        >
          <T f="m" color={muted}>
            Cancel crop
          </T>
        </Tap>
      </SheetFooter>
    </View>
  )
}

const styles = StyleSheet.create({
  guide: { position: 'absolute', backgroundColor: 'rgba(255,255,255,.62)' },
  shade: { position: 'absolute', backgroundColor: shade },
  handle: { position: 'absolute', width: 44, height: 44 },
  dot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderColor: 'white',
    borderWidth: 2,
    backgroundColor: accent,
  },
})
