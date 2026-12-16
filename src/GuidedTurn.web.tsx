import React, { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Image, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  ArrowLeft,
  Box,
  Camera,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react-native'
import {
  Action,
  Round,
  SheetFooter,
  T,
  Tap,
  accent,
  center,
  lilac,
  line,
  muted,
  row,
  spread,
  tile,
} from './ui'
import { frameCount, liveSampler, quarterStops } from './videoFrames'
import { VideoPrivacy, ScanFrames } from './ScanFrames.web'
import { TurnDirection } from './TurnDirection.web'
import { useTurnHint } from './useTurnHint.web'
import { useTurnChimes } from './useTurnChimes.web'
import type { GuidedDraft, VideoCaptureProps } from './VideoCapture'

type Props = Pick<VideoCaptureProps, 'onFrames' | 'restore' | 'canUseFrame'> & {
  resume?: GuidedDraft
  back: () => void
  fallback: () => void
}
type Phase = 'requesting' | 'ready' | 'countdown' | 'moving' | 'failed'
const labels = ['Front', 'Side', 'Back', 'Side', 'Front']
const targets = ['First side', 'Back', 'Other side', 'Front']
const seconds = frameCount - 1
const wait = 3

function stop(stream: MediaStream) {
  stream.getTracks().forEach((track) => track.stop())
}

function cameraError(e: unknown) {
  if (e instanceof DOMException) {
    if (['NotAllowedError', 'SecurityError'].includes(e.name))
      return 'Camera access is off. Allow it in your browser or choose a video instead.'
    if (e.name === 'NotReadableError')
      return 'The camera is busy. Close other camera apps and try again.'
    return 'The rear camera isn’t available in this browser. You can choose a video instead.'
  }
  return e instanceof Error ? e.message : 'Couldn’t open the camera. Try a video from your library.'
}

// Capture is timed, not tracked. Never imply that a camera angle or the
// subject has been verified before reconstruction.
function LiveTurn({
  back,
  fallback,
  finish,
  retaking,
}: {
  retaking: boolean
  back: () => void
  fallback: () => void
  finish: (frames: string[]) => void
}) {
  const { height, width: screenWidth } = useWindowDimensions()
  const safe = useSafeAreaInsets()
  const instructions = useRef<HTMLSpanElement>(null)
  const player = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const dispose = useRef<(() => void) | null>(null)
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const early = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const sampler = useRef<ReturnType<typeof liveSampler> | null>(null)
  const sound = useTurnChimes()
  const audible = sound.mode === 'on'
  const Volume = audible ? Volume2 : VolumeX
  const [phase, set] = useState<Phase>('requesting')
  const framing = useTurnHint(player, phase === 'ready')
  const [error, warn] = useState('')
  const [size, measure] = useState({ width: 0, ratio: 0.75 })
  const [tick, at] = useState(0)
  const [guide, setGuide] = useState<string>()
  const inProgress = phase === 'countdown' || phase === 'moving'
  const returning = phase === 'moving' && tick >= seconds - 4
  // Keep the camera, timing cue and final alignment hint visible together
  // on short landscape screens without making the user scroll mid-turn.
  const landscape = screenWidth >= 520 && height < 550
  const box = landscape
    ? Math.max(94, height * 0.91 - 180 - safe.bottom)
    : Math.min(455, Math.max(128, height * 0.91 - 372 - safe.bottom))
  const width = Math.min(size.width || 240, box * size.ratio)
  const fail = (message: string) => {
    dispose.current?.()
    setGuide(undefined)
    warn(message)
    set('failed')
  }
  useEffect(() => {
    const video = player.current!
    let cancelled = false
    timeout.current = setTimeout(
      () => fail('The camera didn’t open. Check your camera permission or choose a video.'),
      24000,
    )
    const close = () => {
      if (cancelled) return
      cancelled = true
      clearTimeout(timeout.current)
      clearTimeout(timer.current)
      clearTimeout(early.current)
      sound.close()
      sampler.current?.close()
      sampler.current = null
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener('pagehide', leave)
      if (stream.current) {
        stream.current.getTracks().forEach((t) => t.removeEventListener('ended', leave))
        stop(stream.current)
        stream.current = null
      }
      video.pause()
      video.srcObject = null
    }
    const leave = () => {
      if (!cancelled) fail('The camera stopped. Keep this screen open until the turn is complete.')
    }
    const hidden = () => {
      if (document.hidden) leave()
    }
    dispose.current = close
    window.addEventListener('pagehide', leave)
    document.addEventListener('visibilitychange', hidden)
    async function open() {
      try {
        const camera = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { exact: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 24, max: 30 },
          },
        })
        if (cancelled) {
          stop(camera)
          return
        }
        stream.current = camera
        camera.getVideoTracks().forEach((t) => t.addEventListener('ended', leave))
        video.srcObject = camera
        await video.play()
        if (cancelled) return
        clearTimeout(timeout.current)
        timeout.current = setTimeout(
          () => fail('The preview timed out and the camera was closed. Start again when you’re ready.'),
          120000,
        )
        measure((s) => ({ ...s, ratio: video.videoWidth / video.videoHeight || 0.75 }))
        set('ready')
      } catch (e) {
        if (!cancelled) fail(cameraError(e))
      }
    }
    void open()
    return close
  }, [])
  useEffect(() => {
    // When attaching to an existing item, its summary can push the live
    // preview under the footer. Align it before the turn starts.
    if (phase === 'ready' || phase === 'countdown')
      instructions.current?.scrollIntoView({ block: 'start', inline: 'nearest' })
  }, [phase])
  function start() {
    if (phase !== 'ready' || sampler.current || !stream.current) return
    // A long setup must never let the idle timer close a turn in progress.
    clearTimeout(timeout.current)
    const video = player.current!
    try {
      sampler.current = liveSampler(video)
    } catch (e) {
      return fail(cameraError(e))
    }
    const frames: string[] = []
    let zero = performance.now() + wait * 1000
    const cameraReady = () => {
      const track = stream.current?.getVideoTracks()[0]
      return track && !track.muted && track.readyState === 'live'
    }
    const next = () => {
      if (!sampler.current || !stream.current) return
      clearTimeout(early.current)
      const now = performance.now()
      const elapsed = Math.floor((now - zero) / 1000)
      if (elapsed < 0) {
        set('countdown')
        at(-elapsed)
      } else {
        if (elapsed !== frames.length) {
          return fail('Part of the turn was missed. Try again or record with your camera app.')
        }
        // The front is held still until the first cue.
        if (!elapsed) zero = now
        // The playback clock can keep advancing through a phone call or a
        // camera handoff even while the track is supplying empty frames.
        if (!cameraReady())
          return fail('The camera was interrupted. Start again when the camera is free.')
        try {
          frames.push(sampler.current.take(zero + elapsed * 1000))
        } catch (e) {
          return fail(cameraError(e))
        }
        // Reuse the first local JPEG. The sampler reads the video directly,
        // so the guide cannot be baked into the last two captures.
        if (elapsed === seconds - 2) setGuide(frames[0])
        if (quarterStops.includes(elapsed)) sound.cue(frames.length === frameCount)
        if (frames.length === frameCount) {
          dispose.current?.()
          finish(frames)
          return
        }
        set('moving')
        at(elapsed)
      }
      // Schedule against the initial monotonic timestamp; JPEG encoding and
      // busy rendering must not accumulate into a missed final view.
      const remaining = zero + (elapsed + 1) * 1000 - performance.now()
      if (frames.length && remaining > 150) {
        early.current = setTimeout(() => {
          if (cameraReady()) sampler.current?.buffer()
        }, remaining - 150)
      }
      timer.current = setTimeout(next, Math.max(2, remaining + 1))
    }
    next()
  }
  const main =
    phase === 'countdown'
      ? 'Hold the front still'
      : returning
        ? guide
          ? 'Match the front'
          : 'Turn to the front'
        : phase === 'moving'
          ? targets[Math.floor(tick / 4)] + ' in ' + (4 - (tick % 4)) + 's'
          : 'Start at the front'
  if (phase === 'failed')
    return (
      <>
        <View accessibilityRole="alert" style={{ gap: 10 }}>
          <T f="s" size={18}>
            Camera closed
          </T>
          <T color={muted} style={{ lineHeight: 22 }}>
            {error}
          </T>
        </View>
        <Action
          label={retaking ? 'Back to your turn' : 'Back to video options'}
          icon={ArrowLeft}
          on={back}
        />
        {!retaking && <Action secondary label="Use camera app" icon={Video} on={fallback} />}
      </>
    )
  return (
    <>
      <View style={landscape ? { paddingLeft: '47%', minHeight: box, gap: 5 } : { gap: 18 }}>
        <span
          ref={instructions}
          aria-live="polite"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: 1,
            height: 1,
            clipPath: 'inset(50%)',
            overflow: 'hidden',
          }}
        >
          {phase === 'countdown'
            ? 'Hold still. Start in three seconds.'
            : returning
              ? 'Match your starting position in four seconds.'
              : phase === 'moving'
                ? targets[Math.floor(tick / 4)] + ' in four seconds.'
                : ''}
        </span>
        <View style={[spread, { gap: 8, minHeight: 40 }]}>
          <T f="s" size={17} style={{ flexShrink: 1 }}>
            {phase === 'requesting' ? 'Opening the rear camera…' : main}
          </T>
          <View style={[row, { gap: 8 }]}>
            {phase === 'moving' && (
              <T f="m" size={14} color={accent}>
                {seconds - tick}s left
              </T>
            )}
            {phase !== 'requesting' &&
              sound.mode !== 'unavailable' &&
              typeof AudioContext !== 'undefined' && (
                <Tap
                  label={audible ? 'Mute timing chimes' : 'Turn on timing chimes'}
                  on={() => sound.toggle(!inProgress)}
                  style={[
                    row,
                    center,
                    {
                      minHeight: 40,
                      minWidth: 40,
                      paddingHorizontal: 10,
                      gap: 5,
                      borderRadius: 20,
                      backgroundColor: audible ? lilac : tile,
                    },
                  ]}
                >
                  <Volume size={17} color={audible ? accent : muted} />
                  {!inProgress && (
                    <T f="m" size={14} color={audible ? accent : muted}>
                      Chimes
                    </T>
                  )}
                </Tap>
              )}
          </View>
        </View>
        <View
          style={[
            center,
            { height: box, borderRadius: 18, overflow: 'hidden', backgroundColor: '#221e29' },
            landscape && { position: 'absolute', left: 0, width: '44%' },
          ]}
          onLayout={(e) => {
            const width = e.nativeEvent.layout.width
            measure((s) => (s.width === width ? s : { ...s, width }))
          }}
        >
          <div style={{ position: 'relative', width, height: width / size.ratio }}>
            <video
              ref={player}
              muted
              playsInline
              autoPlay
              disablePictureInPicture
              aria-label="Live garment camera"
              onResize={(e) => {
                const { videoWidth: w, videoHeight: h } = e.currentTarget
                if (w && h) measure((s) => (s.ratio === w / h ? s : { ...s, ratio: w / h }))
              }}
              style={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain' }}
            />
            {guide && (
              <img
                src={guide}
                alt=""
                aria-hidden
                draggable={false}
                decoding="async"
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain',
                  opacity: 0.3,
                  pointerEvents: 'none',
                }}
              />
            )}
            {phase !== 'requesting' && (
              <div
                aria-hidden
                style={{
                  position: 'absolute',
                  inset: '6%',
                  border: framing ? '2px dashed #ffd983' : '2px dashed rgba(255,255,255,.95)',
                  borderRadius: 15,
                  boxShadow: '0 0 0 1px rgba(28,19,38,.4), 0 0 0 40px rgba(28,19,38,.2)',
                  pointerEvents: 'none',
                }}
              />
            )}
          </div>
          {(phase === 'requesting' || phase === 'countdown') && (
            <View
              style={[
                center,
                {
                  position: 'absolute',
                  backgroundColor: '#1d162dc9',
                  width: 68,
                  height: 68,
                  borderRadius: 34,
                },
              ]}
            >
              {phase === 'countdown' ? (
                <T f="s" color="white" size={34}>
                  {tick}
                </T>
              ) : (
                <ActivityIndicator color="white" />
              )}
            </View>
          )}
        </View>
        <View accessibilityLiveRegion={phase === 'ready' ? 'polite' : 'none'}>
          <T size={14} color={framing ? '#824316' : muted} style={{ lineHeight: 20, minHeight: 60 }}>
            {framing ??
              (phase === 'countdown'
                ? audible
                  ? 'Start on the first chime. Each new chime marks a quarter turn.'
                  : 'Start when the countdown ends. Turn a quarter circle every 4 seconds.'
                : returning
                  ? 'Line up with the faint image of your first frame as the timer ends.'
                  : phase === 'moving'
                    ? 'Keep the sleeves and hem inside the outline. Turn steadily in one direction.'
                    : 'Leave room around sleeves and hem. Walk right or turn the front left. Aim for a quarter turn every 4 seconds.')}
            {sound.mode === 'unavailable' && ' Sound unavailable.'}
          </T>
        </View>
      </View>
      <SheetFooter>
        <View style={[{ gap: 9 }, landscape && row]}>
          {inProgress ? (
            <>
              <View
                style={[{ minHeight: 38, gap: 6, justifyContent: 'center' }, landscape && { flex: 1 }]}
              >
                <View
                  style={[row, { gap: 3 }]}
                  accessibilityRole="progressbar"
                  accessibilityLabel="Timed turn"
                  accessibilityValue={{ min: 0, max: 16, now: phase === 'countdown' ? 0 : tick }}
                >
                  {Array.from({ length: seconds }, (_, i) => (
                    <View
                      key={i}
                      style={{
                        flex: 1,
                        borderRadius: 5,
                        height: 7,
                        marginLeft: i > 0 && i % 4 === 0 ? 4 : 0,
                        backgroundColor: phase === 'moving' && i < tick ? accent : lilac,
                      }}
                    />
                  ))}
                </View>
                <View style={spread}>
                  {labels.map((label, i) => (
                    <T
                      key={i}
                      size={12}
                      f="m"
                      color={
                        i === (phase === 'countdown' ? 0 : Math.floor(tick / 4) + 1) ? accent : muted
                      }
                    >
                      {label}
                    </T>
                  ))}
                </View>
              </View>
              <Action
                label="Cancel scan"
                secondary
                on={() => {
                  dispose.current?.()
                  back()
                }}
              />
            </>
          ) : (
            <>
              <Action
                label="Start 16-second turn"
                icon={Camera}
                style={landscape && { flex: 1 }}
                on={start}
                disabled={phase !== 'ready'}
              />
              <View style={[spread, landscape && { gap: 15 }]}>
                <Tap
                  label="Back"
                  on={() => {
                    dispose.current?.()
                    back()
                  }}
                  style={[row, { gap: 5, minHeight: 38 }]}
                >
                  <ArrowLeft size={16} color={accent} />
                  <T f="s" color={accent} size={14}>
                    Back
                  </T>
                </Tap>
                {!retaking && (
                  <Tap
                    label="Use camera app"
                    on={() => {
                      dispose.current?.()
                      fallback()
                    }}
                    style={[row, { gap: 6, minHeight: 38 }]}
                  >
                    <Video size={16} color={accent} />
                    <T f="s" size={14} color={accent}>
                      Use camera app
                    </T>
                  </Tap>
                )}
              </View>
            </>
          )}
        </View>
      </SheetFooter>
    </>
  )
}

export function GuidedTurn({ back, fallback, onFrames, resume, restore, canUseFrame }: Props) {
  const [frames, finish] = useState<string[] | undefined>(resume?.frames)
  const [retaking, retake] = useState(false)
  const [all, showAll] = useState(resume?.photoIndex !== undefined)
  const [view, pick] = useState(resume?.view ?? 0)
  const [reverse, flip] = useState(resume?.reverse)
  const { height } = useWindowDimensions()
  const safe = useSafeAreaInsets()
  const available = height * 0.91 - safe.bottom
  const compact = available < 610
  // A replacement turn only supersedes the current one when all 17 frames
  // arrive. Going back or losing the camera restores the previous review.
  if (!frames || retaking)
    return (
      <LiveTurn
        retaking={retaking}
        back={retaking ? () => retake(false) : back}
        fallback={fallback}
        finish={(captured) => {
          finish(captured)
          pick(0)
          flip(undefined)
          retake(false)
        }}
      />
    )
  const unchanged = !!restore && !!resume && frames === resume.frames && !!reverse === !!resume.reverse
  const submit = () => (unchanged ? restore() : onFrames({ frames, reverse, view }))
  if (all)
    return (
      <ScanFrames
        frames={frames}
        initial={view}
        onPhoto={
          canUseFrame
            ? (photoIndex) => onFrames({ frames, reverse, view: photoIndex, photoIndex })
            : undefined
        }
        back={() => showAll(false)}
        create={submit}
        unchanged={unchanged}
      />
    )
  return (
    <>
      <View style={{ gap: compact ? 4 : height < 745 ? 9 : 15 }}>
        <View style={[spread, { gap: 8 }]}>
          <T f="s" size={17}>
            Check your turn
          </T>
          <Tap label="Retake" on={() => retake(true)} style={[row, { minHeight: 39, gap: 6 }]}>
            <RefreshCw color={accent} size={16} />
            <T f="s" size={14} color={accent}>
              Retake
            </T>
          </Tap>
        </View>
        <View
          style={[
            row,
            center,
            { gap: 8, backgroundColor: tile, borderRadius: 15, padding: compact ? 3 : 7 },
          ]}
        >
          <Round
            label="Previous view"
            size={42}
            glyph={18}
            icon={ChevronLeft}
            on={() => pick((view + frameCount - 1) % frameCount)}
          />
          <Image
            accessibilityLabel={'Camera view ' + (view + 1) + ' of ' + frameCount}
            source={{ uri: frames[view] }}
            style={{
              flex: 1,
              height: Math.max(
                76,
                Math.min(298, available - (compact ? 430 : height < 745 ? 532 : 556)),
              ),
            }}
            resizeMode="contain"
          />
          <Round
            label="Next view"
            size={42}
            glyph={18}
            icon={ChevronRight}
            on={() => pick((view + 1) % frameCount)}
          />
        </View>
        <View style={[row, { gap: 6 }]}>
          {quarterStops.map((index, j) => (
            <Tap
              key={index}
              label={'Show ' + labels[j].toLowerCase() + ' at ' + index + ' seconds'}
              on={() => pick(index)}
              selected={view === index}
              style={{ flex: 1, alignItems: 'center', gap: 4 }}
            >
              <View
                style={{
                  borderRadius: 10,
                  overflow: 'hidden',
                  borderWidth: 2,
                  borderColor: view === index ? accent : line,
                  width: '100%',
                  height: compact ? 42 : height < 720 ? 47 : 64,
                  backgroundColor: tile,
                }}
              >
                <Image
                  source={{ uri: frames[index] }}
                  resizeMode="contain"
                  style={{ height: '100%', width: '100%' }}
                />
              </View>
              <T size={12} color={view === index ? accent : muted}>
                {labels[j]}
              </T>
            </Tap>
          ))}
        </View>
        {!compact && (
          <T size={14} color={muted} style={{ lineHeight: 20 }}>
            Can you see the back halfway through and the front at both ends?
          </T>
        )}
        <TurnDirection reverse={!!reverse} change={flip} />
      </View>
      <SheetFooter>
        <View style={{ gap: 10 }}>
          <VideoPrivacy
            canUseFrame={canUseFrame}
            live
            review={() => showAll(true)}
            unchanged={unchanged}
          />
          <Action label={unchanged ? 'Back to 3D model' : 'Create 3D model'} icon={Box} on={submit} />
        </View>
      </SheetFooter>
    </>
  )
}
