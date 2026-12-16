import React, { useEffect, useId, useRef, useState } from 'react'
import { View, useWindowDimensions } from 'react-native'
import {
  Box,
  Camera,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Maximize2,
  Minimize2,
  X,
  Images,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react-native'
import type { GarmentViewerProps } from './GarmentViewer'
import { decodeAtlas, readGarmentModel } from './garmentModel'
import { useLiveCompare } from './useLiveCompare.web'
import type { GarmentStage } from './garmentStage'
import { T, Tap, Round, accent, center, ink, line, muted, row, tile } from './ui'

type Sources = { bytes: Uint8Array; other?: Uint8Array }
type Failure = Sources & { message: string }

function OrbitView({
  bytes,
  label,
  compact,
  compare,
  reference,
  captures: originals,
  failed,
}: GarmentViewerProps & { failed: (error: Failure) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<GarmentStage | null>(null)
  const panel = useRef<HTMLDialogElement>(null)
  const [expanded, expand] = useState(false)
  const [frame, setFrame] = useState<number>()
  const [originalOnly, enlarge] = useState(false)
  const other = compare?.bytes
  const paired = !!(compare || reference)
  const captions = compare
    ? [
        { source: 'In store', label },
        { source: 'Yours', label: compare.label },
      ]
    : reference
      ? reference.first
        ? [reference, { source: 'Your scan', label }]
        : [{ source: 'Store scan', label }, reference]
      : undefined
  const captures = paired ? undefined : originals
  const capture = frame !== undefined ? captures?.[frame] : undefined
  const { height, width } = useWindowDimensions()
  const stacked = height > width * 1.15
  const portraitPair = !!reference && expanded && stacked
  // On short screens keep the angle labels away from the shoulders.
  const inset = (capture || portraitPair) && height < 680 ? 26 : 0
  const viewHeight = inset ? 'calc(100% - ' + inset + 'px)' : '100%'
  const [shown, show] = useState<Sources>()
  const [spinning, setSpinning] = useState(false)
  const [hint, setHint] = useState(true)
  const instructions = useId()
  const ready = shown?.bytes === bytes && shown.other === other
  const preview = useLiveCompare(stage.current, expanded && ready && !paired && !capture, label)
  const inlineCamera = !expanded && !paired && preview.shortcut
  const narrow = width < (inlineCamera ? 390 : 365)
  const description = compare
    ? '3D comparison. In store on the left, ' + label + '. Yours on the right, ' + compare.label + '.'
    : '3D view of ' + label

  useEffect(() => {
    const element = canvas.current!
    let active = true
    let context: WebGL2RenderingContext | null = null
    const bitmaps: ImageBitmap[] = []
    const fail = (message: string) => {
      if (active) failed({ bytes, other, message })
    }
    const lost = () => fail('The 3D view was interrupted.')
    setSpinning(false)
    setHint(true)
    setFrame(undefined)
    show(undefined)
    element.addEventListener('webglcontextlost', lost)
    async function open() {
      const models = [readGarmentModel(bytes)]
      if (other) models.push(readGarmentModel(other))
      context = element.getContext('webgl2', {
        alpha: true,
        antialias: true,
        powerPreference: 'low-power',
      })
      if (!context) return fail('3D viewing needs a browser with WebGL 2.')
      // Only open the renderer when the model and browser both support it.
      const { garmentStage } = await import('./garmentStage')
      if (!active) return
      const [primary, secondary] = await Promise.all(
        models.map(async (model) => {
          const image = await decodeAtlas(model.atlas)
          if ('close' in image) {
            if (active) bitmaps.push(image)
            else image.close()
          }
          return { model, image }
        }),
      )
      if (!active) return
      stage.current = garmentStage(
        element,
        context,
        primary,
        {
          ready: () => show({ bytes, other }),
          interacted: () => setHint(false),
          spinning: setSpinning,
          failed: lost,
        },
        secondary,
      )
    }
    open().catch(() =>
      fail(other ? 'We couldn’t open both 3D models.' : 'We couldn’t open the 3D model.'),
    )
    return () => {
      active = false
      element.removeEventListener('webglcontextlost', lost)
      stage.current?.dispose()
      stage.current = null
      bitmaps.forEach((bitmap) => bitmap.close())
      // A prop change can reuse this canvas. A closed sheet never will.
      if (!element.isConnected) context?.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }, [bytes, other, failed])

  function toggleDetail(next: boolean, camera = false) {
    const shell = panel.current
    if (!shell || next === expanded) return
    // Reuse the WebGL context, geometry and camera position in the top layer.
    // Browsers without modal dialogs can still use the fixed layout.
    if (typeof shell.showModal === 'function') {
      shell.close()
      if (next) shell.showModal()
      else shell.show()
    }
    if (camera) preview.open()
    else preview.close()
    setFrame(undefined)
    expand(next)
    setHint(true)
    if (!camera) requestAnimationFrame(() => canvas.current?.focus({ preventScroll: true }))
  }
  function back() {
    if (preview.active) preview.close()
    else toggleDetail(false)
  }
  function inspect(index: number) {
    if (!captures?.length) return
    const next = (index + captures.length) % captures.length
    stage.current?.face(captures[next].angle)
    setFrame(next)
  }
  function toggleCapture() {
    if (!captures?.length || !stage.current) return
    if (frame !== undefined) return setFrame(undefined)
    enlarge(false)
    const angle = stage.current.angle()
    const scores = captures.map((view) => Math.cos(angle - view.angle))
    inspect(scores.indexOf(Math.max(...scores)))
  }
  function turn(angle: number) {
    stage.current?.face(angle)
  }
  const SpinIcon = spinning ? Pause : Play
  return (
    <div
      style={{
        position: 'relative',
        height: compact
          ? 'clamp(185px, min(34vh, 91vh - 415px), 286px)'
          : reference
            ? 'clamp(224px, min(66vw, 48vh), 397px)'
            : compare
              ? 'clamp(216px, min(46vh, 91vh - 305px), 425px)'
              : 'clamp(254px, min(46vh, 91vh - 348px), 425px)',
      }}
    >
      <dialog
        ref={panel}
        open
        role={expanded ? 'dialog' : 'group'}
        aria-label={
          preview.active
            ? 'Camera view of ' + label
            : paired
              ? 'Compare in 3D'
              : expanded
                ? 'Inspect ' + label
                : 'Interactive garment'
        }
        onCancel={(e) => {
          e.preventDefault()
          back()
        }}
        onKeyDown={(e) => {
          if (expanded && e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
          }
        }}
        onKeyUp={(e) => {
          if (expanded && e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            back()
          }
        }}
        style={{
          position: expanded ? 'fixed' : 'absolute',
          display: 'flex',
          flexDirection: 'column',
          inset: 0,
          height: '100%',
          width: '100%',
          boxSizing: 'border-box',
          maxWidth: 'none',
          maxHeight: 'none',
          border: 0,
          margin: 0,
          // Set each edge in both modes. Removing an individual edge after
          // expansion would restore the browser's default dialog padding.
          paddingTop: expanded ? 'max(8px,env(safe-area-inset-top))' : 0,
          paddingBottom: expanded ? 'max(8px,env(safe-area-inset-bottom))' : 12,
          paddingLeft: expanded ? 'max(10px,env(safe-area-inset-left))' : 0,
          paddingRight: expanded ? 'max(10px,env(safe-area-inset-right))' : 0,
          ...(expanded
            ? {
                overscrollBehavior: 'contain',
                zIndex: 100,
              }
            : {}),
          borderRadius: expanded ? 0 : 19,
          background: 'radial-gradient(ellipse at 48% 39%, #fff, #f7f6f4 56%, #f0eeec)',
          overflow: 'hidden',
        }}
      >
        {expanded && (
          <View style={[row, { gap: 10, paddingHorizontal: 6 }]}>
            <T lines={1} f="s" size={17} style={{ flex: 1 }}>
              {preview.active
                ? 'Camera view'
                : compare
                  ? 'Compare in 3D'
                  : reference
                    ? 'Scan and photo'
                    : label}
            </T>
            {preview.active || captures?.length ? (
              <Tap
                label={
                  preview.active
                    ? 'Back to 3D model'
                    : capture
                      ? 'Show 3D model'
                      : 'Compare captured frame'
                }
                on={preview.active ? preview.close : toggleCapture}
                style={[
                  center,
                  row,
                  {
                    gap: 6,
                    height: 42,
                    backgroundColor: 'white',
                    paddingHorizontal: 13,
                    borderRadius: 24,
                  },
                ]}
              >
                {capture || preview.active ? (
                  <Box color={ink} size={17} />
                ) : (
                  <Images color={ink} size={17} />
                )}
                <T f="s" size={14}>
                  {capture || preview.active ? '3D model' : 'Compare'}
                </T>
              </Tap>
            ) : null}
            <Round label="Exit full view" icon={X} size={44} plain on={() => toggleDetail(false)} />
          </View>
        )}
        {captions && !portraitPair && (
          <View style={[row, { minHeight: expanded && height <= 420 ? 26 : 46 }]}>
            {captions.map(({ source, label: name }, i) => (
              <View key={i} style={[center, { flex: 1, gap: 3, paddingHorizontal: 6 }]}>
                <T
                  size={width < 350 ? 13 : 14}
                  f="s"
                  color={i === 0 ? accent : ink}
                  lines={1}
                  style={{ marginRight: i === 1 && !expanded && width < 400 ? 32 : 0 }}
                >
                  {source}
                </T>
                {expanded && height > 420 && (
                  <T lines={1} color={muted} size={14} style={{ maxWidth: '100%' }}>
                    {name}
                  </T>
                )}
              </View>
            ))}
          </View>
        )}
        <div
          style={{
            position: 'relative',
            flex: 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: portraitPair
              ? reference.first
                ? 'column'
                : 'column-reverse'
              : reference && !reference.first
                ? 'row-reverse'
                : capture && stacked
                  ? 'column'
                  : 'row',
            gap: capture || reference ? 8 : 0,
          }}
        >
          {reference && (
            <div style={{ ...pairPane, backgroundColor: tile }}>
              <div
                role="img"
                aria-label={reference.source + ', ' + reference.label}
                style={{ position: 'absolute', inset: portraitPair ? '14% 10% 7%' : 'min(3vw,16px)' }}
              >
                {reference.image}
              </div>
              {portraitPair && <FrameLabel text={reference.source} />}
            </div>
          )}
          {capture && (
            <div style={{ ...pairPane, backgroundColor: '#F4F2EE' }}>
              <img
                alt={'Captured view ' + (frame! + 1)}
                src={capture.uri}
                style={{ objectFit: 'contain', marginTop: inset, height: viewHeight, width: '100%' }}
              />
              <FrameLabel text="Original" />
              <div style={{ position: 'absolute', right: 6, top: 5 }}>
                <Round
                  plain
                  icon={originalOnly ? Minimize2 : Maximize2}
                  label={originalOnly ? 'Compare with 3D model' : 'Enlarge original'}
                  on={() => enlarge(!originalOnly)}
                  glyph={17}
                  size={40}
                />
              </div>
            </div>
          )}
          {/* Keep this canvas mounted when switching modes, so the mesh
              and its GPU resources are shared with the comparison. */}
          <div
            style={
              capture
                ? {
                    ...pairPane,
                    display: originalOnly ? 'none' : 'block',
                    background: 'radial-gradient(#fff,#f3eef9)',
                  }
                : { position: 'relative', flex: 1, minHeight: 0, minWidth: 0 }
            }
          >
            <span id={instructions} hidden>
              {compare
                ? 'Drag either garment or use arrow keys to turn both together.'
                : 'Drag or use arrow keys to turn.'}{' '}
              Pinch or use plus and minus to zoom. Press Home to reset.
            </span>
            <canvas
              ref={canvas}
              role="img"
              aria-describedby={capture ? undefined : instructions}
              aria-hidden={preview.active || (!!capture && originalOnly)}
              aria-label={capture ? '3D model at captured view ' + (frame! + 1) : description}
              tabIndex={ready && !capture && !preview.active ? 0 : -1}
              style={{
                display: 'block',
                width: '100%',
                height: viewHeight,
                marginTop: inset,
                position: 'relative',
                zIndex: preview.active ? 1 : undefined,
                opacity: ready && (!preview.active || preview.live) ? 1 : 0,
                pointerEvents: capture ? 'none' : undefined,
                outlineOffset: -4,
                borderRadius: 19,
                touchAction: expanded ? 'none' : 'pan-y',
              }}
            />
            {preview.overlay}
            {compare && ready && (
              <div
                aria-hidden
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: 0,
                  bottom: 6,
                  width: 1,
                  pointerEvents: 'none',
                  background:
                    'linear-gradient(transparent, ' + line + ' 15%, ' + line + ' 85%, transparent)',
                }}
              />
            )}
            {capture && <FrameLabel text="3D model" />}
            {portraitPair && <FrameLabel text={reference.first ? 'Your scan' : 'Store scan'} />}
          </div>
          {ready && !expanded && (
            <div style={{ position: 'absolute', right: paired ? 3 : 7, top: paired ? -43 : 7 }}>
              <Round
                plain
                label="Open full 3D view"
                icon={Maximize2}
                glyph={17}
                size={40}
                on={() => toggleDetail(true)}
              />
            </div>
          )}
        </div>
        {preview.active ? (
          preview.controls
        ) : capture && captures ? (
          <FrameControls index={frame!} count={captures.length} show={inspect} />
        ) : ready ? (
          <View style={[row, { paddingHorizontal: 12, justifyContent: 'space-between', gap: 6 }]}>
            <Tap
              label={spinning ? 'Pause spin' : 'Spin garment'}
              on={() => {
                setHint(false)
                stage.current?.spin(!spinning)
              }}
              style={[
                row,
                center,
                {
                  height: 40,
                  gap: 6,
                  width: narrow ? 40 : undefined,
                  paddingHorizontal: narrow ? 0 : 13,
                  borderRadius: 22,
                  backgroundColor: spinning ? ink : 'white',
                },
              ]}
            >
              <SpinIcon size={15} color={spinning ? 'white' : ink} fill={spinning ? 'white' : ink} />
              {!narrow && (
                <T size={14} f="m" color={spinning ? 'white' : ink}>
                  {spinning ? 'Pause' : 'Spin'}
                </T>
              )}
            </Tap>
            {inlineCamera ? (
              <Tap
                label="Camera view"
                on={() => toggleDetail(true, true)}
                style={[
                  row,
                  center,
                  {
                    height: 40,
                    gap: 5,
                    paddingHorizontal: 8,
                    borderRadius: 22,
                    backgroundColor: 'white',
                  },
                ]}
              >
                {width >= 344 && <Camera size={16} color={ink} />}
                <T size={14} f="m">
                  Camera
                </T>
              </Tap>
            ) : (
              hint && (
                <T size={narrow ? 12 : 13} color={muted} style={{ textAlign: 'center', flexShrink: 1 }}>
                  {compare
                    ? narrow
                      ? 'Drag both'
                      : 'Drag to turn both'
                    : reference
                      ? width < 420
                        ? 'Drag scan'
                        : 'Drag the scan to turn'
                      : expanded && !narrow
                        ? 'Drag to turn · Pinch to zoom'
                        : 'Drag to turn'}
                </T>
              )
            )}
            <View style={[row, { gap: 7 }]}>
              <View style={[row, { backgroundColor: 'white', borderRadius: 22 }]}>
                <Round
                  plain
                  label="Zoom out"
                  icon={Minus}
                  size={40}
                  glyph={17}
                  on={() => stage.current?.zoom(false)}
                />
                <View style={{ width: 1, height: 15, backgroundColor: line }} />
                <Round
                  plain
                  label="Zoom in"
                  icon={Plus}
                  size={40}
                  glyph={17}
                  on={() => stage.current?.zoom(true)}
                />
              </View>
              <Round
                plain
                label="Reset view"
                icon={RotateCcw}
                size={40}
                glyph={17}
                on={() => stage.current?.reset()}
              />
            </View>
          </View>
        ) : (
          <>
            {/* Frame the first draw at the same height as the interactive canvas. */}
            <View style={{ height: 40 }} />
            <View
              accessibilityLiveRegion="polite"
              style={[center, { position: 'absolute', inset: 0, gap: 9 }]}
            >
              <Box size={25} color={accent} />
              <T size={14} f="m" color={muted}>
                Opening 3D view…
              </T>
            </View>
          </>
        )}
        {expanded && !capture && !preview.active && height > 420 && (
          <View style={[row, center, { gap: 8, paddingTop: 12, paddingBottom: 6 }]}>
            {['Front', 'Side', 'Back'].map((text, i) => (
              <Tap
                key={text}
                label={'View from ' + text.toLowerCase()}
                on={() => turn((i * Math.PI) / 2)}
                style={[
                  center,
                  {
                    backgroundColor: 'white',
                    borderWidth: 1,
                    borderColor: line,
                    borderRadius: 24,
                    paddingHorizontal: 20,
                    minHeight: 44,
                  },
                ]}
              >
                <T size={14} f="s">
                  {text}
                </T>
              </Tap>
            ))}
          </View>
        )}
      </dialog>
    </div>
  )
}

const pairPane: React.CSSProperties = {
  position: 'relative',
  flex: 1,
  minHeight: 0,
  minWidth: 0,
  borderRadius: 18,
  overflow: 'hidden',
}

function FrameLabel({ text }: { text: string }) {
  return (
    <div
      style={{
        position: 'absolute',
        top: 9,
        left: 10,
        padding: '6px 12px',
        borderRadius: 22,
        backgroundColor: '#fffffff2',
        pointerEvents: 'none',
      }}
    >
      <T f="s" size={14}>
        {text}
      </T>
    </div>
  )
}

function FrameControls({
  index,
  count,
  show,
}: {
  index: number
  count: number
  show: (index: number) => void
}) {
  const { width } = useWindowDimensions()
  const label = 'Frame ' + (index + 1) + ' of ' + count
  return (
    <View
      style={[
        row,
        center,
        { gap: width < 390 ? 6 : 12, alignSelf: 'center', width: '100%', maxWidth: 640, paddingTop: 6 },
      ]}
    >
      <Round
        label="Previous captured view"
        plain
        icon={ChevronLeft}
        size={46}
        on={() => show(index - 1)}
      />
      <input
        type="range"
        min={1}
        max={count}
        value={index + 1}
        style={{ accentColor: accent, flex: 1, minWidth: 20, height: 42, cursor: 'pointer', margin: 0 }}
        aria-label="Captured view"
        aria-valuetext={label}
        onChange={(e) => show(e.currentTarget.valueAsNumber - 1)}
      />
      <View accessibilityLiveRegion="polite" style={{ width: 102, alignItems: 'center' }}>
        <T f="s" size={14}>
          {label}
        </T>
      </View>
      <Round label="Next captured view" plain icon={ChevronRight} size={46} on={() => show(index + 1)} />
    </View>
  )
}

// These frames live only in the initial scan review. Show one at a time if
// the browser can't create or keep a WebGL context.
function OriginalViews({ captures }: { captures: NonNullable<GarmentViewerProps['captures']> }) {
  const [index, show] = useState(0)
  const count = captures.length
  return (
    <View style={[row, { backgroundColor: tile, borderRadius: 15, padding: 8, gap: 6 }]}>
      <Round
        label="Previous captured view"
        icon={ChevronLeft}
        size={44}
        plain
        on={() => show((index + count - 1) % count)}
      />
      <View style={[center, { flex: 1, gap: 5 }]}>
        <img
          alt={'Captured view ' + (index + 1)}
          src={captures[index].uri}
          style={{ width: '100%', height: 'clamp(110px, 22vh, 190px)', objectFit: 'contain' }}
        />
        <View accessibilityLiveRegion="polite">
          <T color={muted} size={14} f="m">
            Original {index + 1} of {count}
          </T>
        </View>
      </View>
      <Round
        label="Next captured view"
        icon={ChevronRight}
        size={44}
        plain
        on={() => show((index + 1) % count)}
      />
    </View>
  )
}

export function GarmentViewer(props: GarmentViewerProps) {
  const [failure, setFailure] = useState<Failure>()
  if (failure?.bytes !== props.bytes || failure.other !== props.compare?.bytes)
    return <OrbitView {...props} failed={setFailure} />
  const captures = props.compare ? undefined : props.captures
  return (
    <View accessibilityLiveRegion="polite" style={{ gap: 10 }}>
      {captures?.length ? <OriginalViews captures={captures} /> : props.fallback}
      <T size={14} color={muted} style={{ textAlign: 'center', lineHeight: 20 }}>
        {captures?.length ? '3D preview unavailable. You can still save the model.' : failure.message}
      </T>
      <Tap label="Retry 3D view" on={() => setFailure(undefined)} style={[center, { minHeight: 40 }]}>
        <T color={accent} f="s" size={14}>
          {captures?.length ? 'Retry 3D view' : 'Try again'}
        </T>
      </Tap>
    </View>
  )
}
