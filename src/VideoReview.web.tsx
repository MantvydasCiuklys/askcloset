import React, { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Image, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  ArrowLeft,
  Box,
  Check,
  Crop,
  Pause,
  Play,
  RefreshCw,
  RotateCw,
  Scissors,
} from 'lucide-react-native'
import { VideoPrivacy, ScanFrames } from './ScanFrames.web'
import { VideoCrop, VideoWindow } from './VideoCrop.web'
import { TurnDirection } from './TurnDirection.web'
import type { ClipDraft, VideoCaptureProps } from './VideoCapture'
import {
  balanceTurn,
  framePosition,
  frameCount,
  loadVideo,
  minimumTurn,
  quarterStops,
  sampleTurn,
  stamp,
  seekVideo,
  timeAt,
  type FullTurn,
  type ClipCrop,
} from './videoFrames'
import {
  Action,
  SheetFooter,
  useSheetWidth,
  useSheetDismiss,
  useUnsavedSheet,
  T,
  Tap,
  accent,
  center,
  ink,
  lilac,
  line,
  muted,
  row,
  spread,
  tile,
} from './ui'

type Props = Pick<VideoCaptureProps, 'onFrames' | 'restore' | 'canUseFrame'> & {
  resume?: ClipDraft
  file: File
  change: (message?: string) => void
}

const labels = ['Front', 'Side', 'Back', 'Side', 'Front']
const jumps = ['front', 'first side', 'back', 'second side', 'final front']
const initial = { start: 0, end: 0, quarterTurns: 0 }

export function VideoReview({ file, change, onFrames, resume, restore, canUseFrame }: Props) {
  const { height, width } = useWindowDimensions()
  const safe = useSafeAreaInsets()
  const [stageWidth, setWidth] = useState(0)
  // Leave room for every angle label above the fixed action on short phones.
  const available = height * 0.91 - safe.bottom
  const compact = available < 635
  const [cropping, setCropping] = useState(resume?.edit === 'crop')
  const [dimensions, setDimensions] = useState({ ratio: 1, maximum: 3 })
  const player = useRef<HTMLVideoElement>(null)
  const work = useRef<AbortController | null>(null)
  const [turn, setTurn] = useState<FullTurn>(resume?.turn ?? initial)
  const [duration, setDuration] = useState(0)
  const [time, setTime] = useState(0)
  const [reverse, setReverse] = useState(resume?.reverse)
  const [frames, setFrames] = useState<string[] | undefined>(resume?.frames)
  const [inspecting, inspect] = useState(resume?.photoIndex !== undefined)
  const [strip, setStrip] = useState<string[]>(() =>
    resume ? quarterStops.map((i) => resume.frames[i]) : [],
  )
  const [playing, setPlaying] = useState(false)
  const [before, setBefore] = useState<{ turn: FullTurn; reverse?: boolean }>()
  const [balance, setBalance] = useState(false)
  const [phase, setPhase] = useState<'opening' | 'reading' | 'ready' | 'timing' | 'preparing'>('opening')
  const [progress, setProgress] = useState(0)
  const [error, warn] = useState('')
  const ready = phase === 'ready'
  const missingPreviews = ready && strip.length !== quarterStops.length
  const trimmed = turn.start !== 0 || turn.end !== duration
  const changeCrop = (crop: ClipCrop) => {
    setTurn({ ...turn, crop: crop.zoom > 1 ? crop : undefined, moments: undefined })
    warn('')
  }
  // The adjustment timeline shows the whole file. Playback must reach footage
  // outside a previous trim to let people recover a missed front view.
  const offset = before ? 0 : turn.start
  const end = before ? duration : turn.end
  const elapsed = Math.max(0, time - offset)
  const length = end - offset
  const nearest = quarterStops.reduce((best, index) =>
    Math.abs(timeAt(turn, index) - time) < Math.abs(timeAt(turn, best) - time) ? index : best,
  )
  // The player must stay mounted through edits and rotation. Removing it
  // would discard the decoder, current time and sampled preview frames.
  const split = !inspecting && width - safe.left - safe.right >= 540 && (height < 615 || width >= 935)
  const tight = split && height < 510
  useSheetWidth(split ? 895 : undefined)
  const stageHeight = split
    ? Math.max(100, Math.min(388, height - (tight ? 207 : 290) - (before ? 0 : 20)))
    : cropping
      ? Math.max(104, Math.min(334, available - 455))
      : Math.min(310, height * 0.3, Math.max(84, available - (compact ? 422 : 500)))
  const adjusting = phase === 'timing'
  const pacing = turn.moments
    ? turn.moments.length
      ? 'Timing adjusted'
      : 'Original timing kept'
    : undefined

  function newTask() {
    work.current?.abort()
    const task = new AbortController()
    work.current = task
    warn('')
    setProgress(0)
    return task.signal
  }

  async function review(next: FullTurn, position: number) {
    const video = player.current
    if (!video) return
    const signal = newTask()
    setFrames(undefined)
    setStrip([])
    setPhase('reading')
    setTurn(next)
    try {
      const previews = await sampleTurn(video, next, signal, undefined, setProgress)
      await seekVideo(video, position, signal)
      if (signal.aborted) return
      setStrip(previews)
      setTime(position)
      setPhase('ready')
    } catch (e) {
      if (signal.aborted) return
      if (video.error) return change(e instanceof Error ? e.message : 'Try a different video.')
      // A failed seek or canvas read can affect a single frame. Keep the
      // playable clip and edits, but never use previews from a prior trim.
      video.currentTime = framePosition(video, position)
      setTime(position)
      setPhase('ready')
    }
  }

  useEffect(() => {
    const video = player.current!
    const signal = newTask()
    const url = URL.createObjectURL(file)
    loadVideo(video, url, signal)
      .then((length) => {
        if (signal.aborted) return
        setDuration(length)
        setDimensions({
          ratio: video.videoWidth / video.videoHeight,
          maximum: Math.min(3, Math.floor(Math.min(video.videoWidth, video.videoHeight) / 6) / 20),
        })
        const selection = resume?.turn ?? { ...initial, end: length }
        if (resume?.edit) {
          setBalance(resume.edit === 'balance' || !!selection.moments)
          setBefore({ turn: selection, reverse: resume.reverse })
        }
        if (resume) {
          // A decoder seeking back to the same instant can choose a different
          // adjacent frame. Reuse the original JPEGs until an edit is applied.
          return seekVideo(video, selection.start, signal).then(() => {
            if (signal.aborted) return
            setTime(selection.start)
            setPhase('ready')
          })
        }
        return review(selection, selection.start)
      })
      .catch((e) => {
        if (!signal.aborted) change(e instanceof Error ? e.message : 'Try another video.')
      })
    return () => {
      work.current?.abort()
      video.pause()
      video.removeAttribute('src')
      video.load()
      URL.revokeObjectURL(url)
    }
  }, [file])

  useEffect(() => {
    if (!playing || !ready) return
    const video = player.current!
    let request: number
    let last = -1
    function tick() {
      if (video.paused && !video.ended) return
      if (video.currentTime >= end - 0.005 || video.ended) {
        video.pause()
        video.currentTime = framePosition(video, end)
        setTime(end)
        return
      }
      if (video.currentTime - last >= 0.05) {
        setTime(video.currentTime)
        last = video.currentTime
      }
      request = requestAnimationFrame(tick)
    }
    function pauseWhenHidden() {
      if (!document.hidden) return
      video.pause()
      setTime(Math.min(video.currentTime, end))
    }
    document.addEventListener('visibilitychange', pauseWhenHidden)
    request = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(request)
      document.removeEventListener('visibilitychange', pauseWhenHidden)
    }
  }, [playing, ready, end])

  function seek(target: number) {
    const video = player.current
    if (!video || !ready) return
    video.pause()
    video.currentTime = framePosition(video, target)
    setTime(target)
    warn('')
  }

  function play() {
    const video = player.current
    if (!video || !ready) return
    if (!video.paused) {
      video.pause()
      setTime(video.currentTime)
      return
    }
    if (time < offset || time >= end - 0.05) seek(offset)
    video.play().catch((e) => {
      if (e.name !== 'AbortError') warn('Use the timeline or tap a preview to inspect the video.')
    })
  }

  function trim(start: number, end: number) {
    if (end - start < minimumTurn) return warn('Keep at least one second between the start and end.')
    seek(Math.max(start, Math.min(end, time)))
    setTurn({ ...turn, start, end, moments: undefined })
  }

  // While trimming, leave the player visible and postpone thumbnail
  // extraction until both boundaries have been set.
  function adjust() {
    seek(time)
    setBalance(!!turn.moments)
    setBefore({ turn, reverse })
  }
  async function finishAdjust(apply: boolean) {
    const video = player.current
    if (!before || !ready || !video) return
    let next = apply ? turn : before.turn
    if (apply && balance && !next.moments) {
      video.pause()
      setPlaying(false)
      const signal = newTask()
      setPhase('timing')
      try {
        const moments = await balanceTurn(video, next, signal, setProgress)
        if (signal.aborted) return
        next = { ...next, moments }
      } catch {
        if (!signal.aborted) {
          stopPreparing()
          setBalance(false)
          warn('Couldn’t check the timing. Try again or keep the original pace.')
        }
        return
      }
    } else if (apply && !balance && next.moments) {
      next = { ...next, moments: undefined }
    }
    const position = Math.max(next.start, Math.min(next.end, time))
    setBefore(undefined)
    setCropping(false)
    if (!apply) {
      setTurn(before.turn)
      setReverse(before.reverse)
    }
    // Revisiting an existing model should be instant. Direction changes
    // reuse the JPEGs but still require a differently oriented mesh.
    if (restore && next === resume?.turn && (!apply || !!reverse === !!resume.reverse)) return restore()
    if (next === before.turn && !missingPreviews) seek(position)
    else review(next, position)
  }

  function stopPreparing() {
    work.current?.abort()
    const video = player.current
    if (video) video.currentTime = framePosition(video, time)
    setPhase('ready')
  }

  const unchanged = !!restore && !!resume && frames === resume.frames && !!reverse === !!resume.reverse
  function submit(samples: string[]) {
    if (unchanged) return restore()
    onFrames({ file, turn, reverse, frames: samples })
  }

  async function prepare(inspectFirst: boolean) {
    const video = player.current
    if (!video || !ready || strip.length !== quarterStops.length) return
    video.pause()
    setPlaying(false)
    if (frames) {
      if (inspectFirst) inspect(true)
      else submit(frames)
      return
    }
    const signal = newTask()
    setPhase('preparing')
    let sampled: string[]
    try {
      sampled = await sampleTurn(video, turn, signal, strip, setProgress)
    } catch {
      if (!signal.aborted) {
        stopPreparing()
        warn('Couldn’t read every frame. Adjust the trim or try another video.')
      }
      return
    }
    if (signal.aborted) return
    video.currentTime = framePosition(video, time)
    setPhase('ready')
    if (inspectFirst) {
      setFrames(sampled)
      inspect(true)
    } else submit(sampled)
  }

  const Toggle = playing ? Pause : Play
  const adjusted =
    !!turn.crop || !!turn.quarterTurns || !!turn.moments || trimmed || reverse !== undefined
  const confirmChange = useUnsavedSheet(ready && adjusted && !unchanged, 'your video adjustments')
  useSheetDismiss(
    inspecting
      ? () => inspect(false)
      : phase === 'timing' || phase === 'preparing'
        ? stopPreparing
        : before && ready
          ? () => finishAdjust(false)
          : undefined,
  )
  const timingOption = (
    <Tap
      selected={balance}
      label="Balance uneven timing"
      on={() => {
        setBalance(!balance)
        warn('')
      }}
      style={[row, { gap: 10, minHeight: tight ? 44 : 46 }]}
    >
      <View
        style={[
          center,
          {
            height: 22,
            width: 22,
            borderWidth: 1.5,
            borderColor: balance ? accent : muted,
            backgroundColor: balance ? accent : 'white',
            borderRadius: 6,
          },
        ]}
      >
        {balance && <Check size={16} color="white" strokeWidth={2.5} />}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T f="s" size={14}>
          Balance uneven timing
        </T>
        {!tight && (
          <T color={muted} size={13}>
            Try this if you paused or changed speed.
          </T>
        )}
      </View>
    </Tap>
  )
  const toolbar = (
    <View style={[spread, { gap: 10, flexWrap: 'wrap' }]}>
      <Tap
        label={before ? 'Cancel adjustments' : 'Change video'}
        disabled={!!before && !ready}
        on={() => (before ? finishAdjust(false) : confirmChange(() => change()))}
        style={[row, { minHeight: 40, gap: 5 }]}
      >
        <ArrowLeft size={16} color={accent} />
        <T size={14} color={accent} f="m">
          {before ? 'Cancel' : 'Change video'}
        </T>
      </Tap>
      {before ? (
        <>
          <Tap
            label="Rotate video"
            on={() =>
              setTurn({ ...turn, moments: undefined, quarterTurns: (turn.quarterTurns + 1) % 4 })
            }
            disabled={!ready}
            style={[row, { gap: 5, minHeight: 40 }]}
          >
            <RotateCw size={16} color={accent} />
            <T size={14} color={accent} f="s">
              Rotate
            </T>
          </Tap>
          {dimensions.maximum > 1 && (
            <Tap
              label={cropping ? 'Trim video' : 'Crop video'}
              on={() => {
                seek(time)
                setCropping(!cropping)
              }}
              disabled={!ready}
              style={[row, { gap: 5, minHeight: 40 }]}
            >
              {cropping ? <Scissors size={16} color={accent} /> : <Crop size={16} color={accent} />}
              <T size={14} color={accent} f="s">
                {cropping ? 'Trim' : 'Crop'}
              </T>
            </Tap>
          )}
        </>
      ) : (
        <Tap
          label="Adjust trim and direction"
          on={adjust}
          disabled={!ready}
          style={[
            row,
            {
              gap: 6,
              paddingHorizontal: 13,
              minHeight: 40,
              borderRadius: 14,
              backgroundColor: lilac,
            },
          ]}
        >
          <Scissors size={15} color={accent} />
          <T size={14} color={accent} f="s">
            Adjust
          </T>
        </Tap>
      )}
    </View>
  )
  return (
    <>
      <View
        style={{
          gap: split ? 18 : compact ? 4 : 8,
          display: inspecting ? 'none' : 'flex',
          flexDirection: split ? 'row' : 'column',
        }}
      >
        {!split && toolbar}
        <View style={[{ gap: compact ? 4 : 8 }, split && { flex: 1 }]}>
          <View
            onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
            style={{ height: stageHeight, borderRadius: 17, backgroundColor: tile, overflow: 'hidden' }}
          >
            <VideoWindow
              width={stageWidth}
              height={stageHeight}
              ratio={dimensions.ratio}
              crop={turn.crop}
              turns={turn.quarterTurns}
              editing={cropping && ready}
              change={changeCrop}
            >
              <video
                muted
                playsInline
                disablePictureInPicture
                aria-label="Garment video"
                preload="auto"
                ref={player}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={() => setTime(end)}
                style={{ display: 'block', width: '100%', height: '100%', objectFit: 'fill' }}
              />
            </VideoWindow>
            {ready ? (
              cropping ? null : (
                <Tap
                  label={playing ? 'Pause video' : 'Play video'}
                  on={play}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    justifyContent: 'flex-end',
                    alignItems: 'flex-start',
                    padding: 10,
                  }}
                >
                  <View
                    style={[
                      center,
                      { borderRadius: 22, height: 42, width: 42, backgroundColor: '#281f31dd' },
                    ]}
                  >
                    <Toggle size={17} color="white" fill="white" />
                  </View>
                </Tap>
              )
            ) : (
              <View style={[center, { flex: 1, backgroundColor: tile, gap: 10, paddingHorizontal: 10 }]}>
                <ActivityIndicator color={accent} size="large" />
                <T f="m" size={14} color={muted}>
                  {phase === 'opening'
                    ? 'Opening video…'
                    : adjusting
                      ? 'Checking motion · ' + progress + '%'
                      : phase === 'reading'
                        ? 'Preparing previews…'
                        : 'Preparing frame ' + Math.min(frameCount, progress + 1) + ' of ' + frameCount}
                </T>
              </View>
            )}
          </View>

          <View style={[row, { gap: 10, minHeight: 35 }]}>
            <input
              type="range"
              aria-label="Video position"
              aria-valuetext={stamp(elapsed) + ' of ' + stamp(length)}
              min={0}
              max={length || 1}
              step={0.01}
              value={elapsed}
              onChange={(e) => seek(offset + Number(e.currentTarget.value))}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
                e.preventDefault()
                const delta = (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 1 : 0.1)
                seek(Math.max(offset, Math.min(time + delta, end)))
              }}
              disabled={!ready}
              style={{
                flex: 1,
                minWidth: 0,
                margin: 0,
                height: compact ? 36 : 44,
                accentColor: accent,
                cursor: 'pointer',
              }}
            />
            <span
              style={{
                fontFamily: 'Medium',
                fontSize: 13,
                fontVariantNumeric: 'tabular-nums',
                color: muted,
              }}
            >
              {stamp(elapsed)} / {stamp(length)}
            </span>
          </View>
        </View>
        <View
          style={{
            width: split ? (width < 720 ? 268 : 332) : undefined,
            gap: tight ? 3 : compact ? 6 : 11,
            justifyContent: 'center',
          }}
        >
          {split && toolbar}
          {adjusting ? (
            <View accessibilityLiveRegion="polite">
              <T size={14} color={muted}>
                Looking for pauses on this device. Your trim stays the same.
              </T>
            </View>
          ) : before && cropping ? (
            <VideoCrop
              crop={turn.crop}
              turns={turn.quarterTurns}
              change={changeCrop}
              maximum={dimensions.maximum}
            />
          ) : before ? (
            <View style={{ gap: tight ? 3 : 8 }}>
              <View style={[spread, { gap: 8 }]}>
                <T size={14} color={muted} style={{ lineHeight: 19, flex: 1 }}>
                  {trimmed
                    ? 'Keep one full turn.'
                    : tight
                      ? 'Set the start and end at the front.'
                      : 'Find the front, then set each end.'}
                </T>
                {trimmed && (
                  <Tap
                    label="Reset trim"
                    disabled={!ready}
                    on={() => trim(0, duration)}
                    style={[center, { minHeight: 34 }]}
                  >
                    <T size={14} color={accent} f="s">
                      Reset trim
                    </T>
                  </Tap>
                )}
              </View>
              <View style={[row, { gap: 8 }]}>
                {(['start', 'end'] as const).map((edge) => (
                  <Tap
                    key={edge}
                    label={'Set ' + edge}
                    disabled={!ready}
                    on={() => (edge === 'start' ? trim(time, turn.end) : trim(turn.start, time))}
                    style={[
                      center,
                      {
                        flex: 1,
                        borderWidth: 1,
                        borderColor: line,
                        minHeight: tight ? 48 : 56,
                        borderRadius: 14,
                        gap: 2,
                      },
                    ]}
                  >
                    <T size={14} f="s" color={ink}>
                      Set {edge}
                    </T>
                    <T size={13} color={muted}>
                      {stamp(turn[edge])}
                    </T>
                  </Tap>
                ))}
              </View>
              <TurnDirection reverse={!!reverse} change={setReverse} />
              {!tight && timingOption}
            </View>
          ) : missingPreviews ? (
            <View accessibilityRole="alert">
              <T size={14} color={muted} style={{ lineHeight: 20 }}>
                Couldn’t read every preview. Try again or tap Adjust to trim the clip.
              </T>
            </View>
          ) : (
            <>
              {(!compact || pacing) && (
                <T size={13} f="m" color={muted}>
                  {pacing ?? 'Check both sides and the back'}
                </T>
              )}
              <View style={[row, { gap: 6 }]}>
                {quarterStops.map((index, i) => {
                  const active = ready && index === nearest
                  return (
                    <Tap
                      key={index}
                      label={'Jump to ' + jumps[i]}
                      selected={active}
                      disabled={!ready}
                      on={() => seek(timeAt(turn, index))}
                      style={{ flex: 1, gap: 4 }}
                    >
                      <View
                        style={{
                          height: compact ? 40 : width < 375 ? 54 : 67,
                          borderRadius: 11,
                          backgroundColor: tile,
                          overflow: 'hidden',
                          borderWidth: 2,
                          borderColor: active ? accent : 'transparent',
                        }}
                      >
                        {strip[i] && (
                          <Image
                            source={{ uri: strip[i] }}
                            resizeMode="contain"
                            style={{ width: '100%', height: '100%' }}
                          />
                        )}
                      </View>
                      <T
                        f={active ? 's' : 'm'}
                        size={12}
                        color={active ? accent : muted}
                        style={{ textAlign: 'center' }}
                      >
                        {labels[i]}
                      </T>
                    </Tap>
                  )
                })}
              </View>

              <TurnDirection reverse={!!reverse} change={setReverse} disabled={!ready} />
            </>
          )}
        </View>
      </View>
      {inspecting && frames ? (
        <ScanFrames
          frames={frames}
          initial={resume?.frames === frames ? resume.photoIndex : undefined}
          onPhoto={
            canUseFrame
              ? (photoIndex) => onFrames({ file, turn, reverse, frames, photoIndex })
              : undefined
          }
          back={() => inspect(false)}
          create={() => submit(frames)}
          unchanged={unchanged}
        />
      ) : (
        <SheetFooter>
          <View style={{ gap: 10 }}>
            {!!error && (
              <View accessibilityRole="alert">
                <T color="#904530" size={14}>
                  {error}
                </T>
              </View>
            )}
            <View
              style={{
                gap: 10,
                flexDirection: split ? 'row' : 'column',
                alignItems: split ? 'center' : 'stretch',
              }}
            >
              {!before && !missingPreviews && phase !== 'preparing' && (
                <View style={split && { flex: 1 }}>
                  <VideoPrivacy
                    canUseFrame={canUseFrame}
                    review={() => prepare(true)}
                    disabled={!ready}
                    unchanged={unchanged}
                  />
                </View>
              )}
              {tight && before && !cropping && !adjusting && (
                <View style={{ flex: 1 }}>{timingOption}</View>
              )}
              {adjusting ? (
                <Action
                  style={split && { flex: 1 }}
                  secondary
                  label="Cancel timing check"
                  on={stopPreparing}
                />
              ) : before ? (
                <Action
                  label="Apply adjustments"
                  caption={tight && width < 680 ? 'Apply' : undefined}
                  style={split && { flex: 1, height: tight ? 44 : 50 }}
                  on={() => finishAdjust(true)}
                  icon={Check}
                  disabled={!ready}
                />
              ) : missingPreviews ? (
                <Action
                  style={split && { flex: 1 }}
                  label="Retry previews"
                  on={() => review(turn, time)}
                  icon={RefreshCw}
                />
              ) : phase === 'preparing' ? (
                <Action
                  style={split && { flex: 1 }}
                  secondary
                  label="Cancel preparation"
                  on={stopPreparing}
                />
              ) : (
                <Action
                  icon={Box}
                  style={split && { width: width < 700 ? 202 : 248, paddingHorizontal: 6 }}
                  label={unchanged ? 'Back to 3D model' : 'Create 3D model'}
                  on={() => prepare(false)}
                  disabled={!ready}
                />
              )}
            </View>
          </View>
        </SheetFooter>
      )}
    </>
  )
}
