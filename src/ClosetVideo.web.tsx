import React, { useEffect, useRef, useState } from 'react'
import { View, useWindowDimensions } from 'react-native'
import {
  ArrowLeft,
  Box,
  Camera,
  ChevronLeft,
  ChevronRight,
  Film,
  Pause,
  Play,
  ShieldCheck,
  Video,
} from 'lucide-react-native'
import { batchPhotos, type BatchPhoto } from './capture'
import { useBatchCheck } from './useBatchCheck'
import type { ClosetVideoProps } from './ClosetVideo'
import { PhotoProgress } from './PhotoProgress'
import { requirePhotoAccount } from './service'
import { freshData } from './stylist'
import { clipPosition, loadVideo, seekVideo, stamp } from './videoFrames'
import { cameraOptions } from './cameraOptions'
import { LiveWardrobe } from './LiveWardrobe.web'
import { VideoSelection } from './VideoSelection.web'
import { grabStill, photoLimit, pickStills, type Still } from './videoCloset.web'
import {
  Action,
  Photo,
  Round,
  SheetFooter,
  T,
  Tap,
  accent,
  center,
  lilac,
  muted,
  row,
  spread,
  tile,
  useSheetDismiss,
  useSheetPage,
  useSheetWidth,
  useUnsavedSheet,
} from './ui'

const examples = freshData().items.filter((p) => ['knit', 'shirt', 'jeans'].includes(p.id))
type Selection = Still & { included: boolean }

function Back({ label, on }: { label: string; on: () => void }) {
  return (
    <Tap label={label} on={on} style={[row, { gap: 5, minHeight: 44, alignSelf: 'flex-start' }]}>
      <ArrowLeft size={16} color={accent} />
      <T color={accent} size={14} f="s">
        {label}
      </T>
    </Tap>
  )
}

export function ClosetVideo({ back, scan3d, review }: ClosetVideoProps) {
  const [source, choose] = useState<File | Still[] | 'live'>()
  useSheetPage(source === 'live' ? 'camera' : source ? 'review' : 'options')
  const [error, warn] = useState('')
  const { width, height } = useWindowDimensions()
  const camera = useRef<HTMLInputElement>(null)
  const library = useRef<HTMLInputElement>(null)
  const { phone, live } = cameraOptions(width)
  const compact = height < 680
  const landscape = height < 510 && width >= 520
  useSheetWidth(!source && landscape ? 630 : undefined)
  function select(e: React.ChangeEvent<HTMLInputElement>) {
    const next = e.target.files?.[0]
    e.target.value = ''
    if (!next) return
    if (!next.size || (!next.type.startsWith('video/') && !/\.(mov|mp4|webm|m4v|3gp)$/i.test(next.name)))
      return warn('Choose a video from your camera or library.')
    warn('')
    choose(next)
  }
  if (source === 'live') return <LiveWardrobe back={() => choose(undefined)} review={choose} />
  if (source)
    return (
      <ReviewPhotos
        source={source}
        review={review}
        change={(message) => {
          choose(undefined)
          warn(message ?? '')
        }}
      />
    )
  return (
    <>
      <input ref={camera} hidden type="file" accept="video/*" capture="environment" onChange={select} />
      <input ref={library} hidden type="file" accept="video/*" onChange={select} />
      <View style={{ gap: compact ? 6 : 12 }}>
        <View style={[spread, { gap: 8 }]}>
          <Back label="Back to photos" on={back} />
          <T f="m" size={13} color={muted}>
            Up to {photoLimit} photos
          </T>
        </View>
        {!landscape && (
          <View
            style={[
              row,
              center,
              { gap: 6, backgroundColor: lilac, padding: compact ? 9 : 14, borderRadius: 18 },
            ]}
          >
            {examples.map((piece, i) => (
              <React.Fragment key={piece.id}>
                {i > 0 && <ChevronRight size={16} color={accent} />}
                <View
                  style={{
                    height: compact ? 60 : height < 780 ? 88 : 120,
                    flex: 1,
                    backgroundColor: 'white',
                    borderRadius: 13,
                    padding: 7,
                  }}
                >
                  <Photo item={piece} shadow />
                </View>
              </React.Fragment>
            ))}
          </View>
        )}
        <T f="s" size={compact ? 18 : 20}>
          {live ? 'Scan one piece at a time' : 'Several pieces, one video'}
        </T>
        <T color={muted} size={compact ? 14 : 15} style={{ lineHeight: compact ? 19 : 21 }}>
          {live
            ? 'Hold still for the check mark. For video, show each item for 2 seconds, up to 1 minute total.'
            : 'Show each piece for two seconds against a plain background. Keep the video under a minute.'}
        </T>
        {scan3d && (
          <Tap
            label="Try a 3D scan"
            on={scan3d}
            style={[row, { minHeight: 44, gap: 7, flexWrap: 'wrap', alignContent: 'center' }]}
          >
            <Box size={17} color={accent} />
            <T size={14} color={muted}>
              One item, all angles?
            </T>
            <T size={14} f="s" color={accent}>
              Try a 3D scan
            </T>
            <ChevronRight size={16} color={accent} />
          </Tap>
        )}
      </View>
      <SheetFooter>
        <View style={{ gap: compact ? 7 : 12 }}>
          {!!error && (
            <View accessibilityRole="alert">
              <T size={14} color="#904530">
                {error}
              </T>
            </View>
          )}
          <View style={[row, { gap: 6, alignItems: 'flex-start' }]}>
            <ShieldCheck size={17} color={muted} />
            <T color={muted} size={13} style={{ flex: 1, lineHeight: 18 }}>
              Video stays on this device. Review your photos before sending any.
            </T>
          </View>
          <View style={{ flexDirection: landscape ? 'row' : 'column', gap: 7 }}>
            {live && (
              <Action
                label="Start live scan"
                caption={landscape ? 'Live scan' : undefined}
                icon={Camera}
                on={() => {
                  warn('')
                  choose('live')
                }}
                style={{
                  height: compact ? 44 : 50,
                  flex: landscape ? 1 : undefined,
                  paddingHorizontal: 4,
                }}
              />
            )}
            <View style={[row, { gap: 8, flex: landscape ? 2 : undefined }]}>
              {phone && (
                <Action
                  label="Record video"
                  caption={width < 375 || landscape ? 'Record' : undefined}
                  secondary={live}
                  icon={Video}
                  on={() => camera.current?.click()}
                  style={{ flex: 1, paddingHorizontal: 3, height: compact ? 44 : 50 }}
                />
              )}
              <Action
                label="Choose video"
                caption={width < 365 || landscape ? 'Choose' : undefined}
                icon={Film}
                on={() => library.current?.click()}
                secondary={phone}
                style={{ flex: 1, paddingHorizontal: 3, height: compact ? 44 : 50 }}
              />
            </View>
          </View>
        </View>
      </SheetFooter>
    </>
  )
}

function ReviewPhotos({
  source,
  review,
  change,
}: Pick<ClosetVideoProps, 'review'> & { source: File | Still[]; change: (message?: string) => void }) {
  const live = Array.isArray(source)
  const file = live ? undefined : source
  const video = useRef<HTMLVideoElement>(null)
  const operation = useRef<AbortController | null>(null)
  const [phase, setPhase] = useState<'loading' | 'choose' | 'moment' | 'sending'>(
    live ? 'choose' : 'loading',
  )
  useSheetPage(phase, phase === 'choose')
  const [frames, update] = useState<Selection[]>(() =>
    live ? source.map((s) => ({ ...s, included: true })) : [],
  )
  const [changed, markChanged] = useState(false)
  const [replace, edit] = useState<number>()
  const [error, warn] = useState('')
  const [progress, advance] = useState(0)
  const [current, show] = useState(0)
  const [playing, play] = useState(false)
  const [seeking, seek] = useState(false)
  const [index, check] = useState(0)
  const completed = useRef<BatchPhoto[]>([])
  const batchCheck = useBatchCheck()
  const { width, height } = useWindowDimensions()
  const selected = frames.filter((s) => s.included)
  const active = phase === 'moment'
  const split = height < 510 && width >= 520
  const partial = phase === 'sending' && index > 0
  useSheetWidth(
    active ? (split ? 672 : 558) : phase === 'choose' && (split || frames.length > 2) ? 612 : undefined,
  )
  const confirmDiscard = useUnsavedSheet(
    partial || (phase === 'choose' && (live || changed)),
    partial
      ? 'the photos still waiting for results'
      : live
        ? 'the photos from this live scan'
        : 'the moments you picked from this video',
  )
  useSheetDismiss(active ? done : phase === 'sending' ? cancelAnalysis : undefined)
  const duration = video.current?.duration || 0
  const changing = replace !== undefined
  const match = frames.findIndex((s, i) => i !== replace && Math.abs(s.time - current) < 0.11)
  const blocked = match !== -1
  useEffect(() => {
    if (!file) return () => operation.current?.abort()
    const player = video.current!
    const controller = new AbortController()
    const signal = controller.signal
    const url = URL.createObjectURL(file)
    operation.current = controller
    async function prepare() {
      const duration = await loadVideo(player, url, signal, 'closet')
      if (duration > 60.5)
        throw new Error('Choose a clip up to one minute long. You can trim it in your camera roll.')
      const stills = await pickStills(player, signal, advance)
      if (signal.aborted) return
      update(stills.map((s) => ({ ...s, included: true })))
      setPhase('choose')
    }
    prepare().catch((e) => {
      if (!signal.aborted) change(e instanceof Error ? e.message : 'Try another video.')
    })
    return () => {
      controller.abort()
      operation.current?.abort()
      player.pause()
      player.removeAttribute('src')
      player.load()
      URL.revokeObjectURL(url)
    }
  }, [file])
  function jump(position: number) {
    const player = video.current!
    player.pause()
    play(false)
    const at = clipPosition(player, position)
    show(at)
    warn('')
    seek(true)
    operation.current?.abort()
    const controller = new AbortController()
    operation.current = controller
    seekVideo(player, at, controller.signal)
      .catch(() => {
        if (!controller.signal.aborted)
          warn('Couldn’t reach this moment. Try another spot in the video.')
      })
      .finally(() => {
        if (!controller.signal.aborted) seek(false)
      })
  }
  function pick(index?: number) {
    edit(index)
    setPhase('moment')
    jump(index !== undefined ? frames[index].time : 0)
  }
  function done() {
    operation.current?.abort()
    video.current?.pause()
    play(false)
    warn('')
    setPhase('choose')
  }
  function toggle(i: number) {
    markChanged(true)
    update(frames.map((s, j) => (i === j ? { ...s, included: !s.included } : s)))
  }
  function useMoment() {
    const player = video.current
    if (!player?.paused || seeking || playing || blocked || error) return
    try {
      // Replacing a skipped photo must never silently select it for transmission.
      // Keep other moments, even skipped ones, until the user replaces them.
      const previous = frames.filter((_, i) => i !== replace)
      if (previous.length >= photoLimit) return
      const next = {
        ...grabStill(player, current),
        included: replace === undefined || frames[replace].included,
      }
      markChanged(true)
      update([...previous, next].sort((a, b) => a.time - b.time))
      done()
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Try another moment.')
    }
  }
  function cancelAnalysis() {
    operation.current?.abort()
    batchCheck.cancel()
    // Dismissals preserve the entire selection, including pending live photos.
    setPhase('choose')
  }
  function stop() {
    const finished = completed.current
    cancelAnalysis()
    if (finished.some((p) => p.capture)) confirmDiscard(() => review(finished))
  }
  async function analyze() {
    if (!selected.length || phase !== 'choose' || !requirePhotoAccount()) return
    operation.current?.abort()
    const controller = new AbortController()
    operation.current = controller
    completed.current = []
    warn('')
    check(0)
    setPhase('sending')
    const detect = batchCheck.start()
    for (const [i, shot] of selected.entries()) {
      if (controller.signal.aborted) return
      check(i)
      try {
        const photo = await detect(shot.original, shot.size)
        if (controller.signal.aborted) return
        completed.current.push(...batchPhotos(photo))
      } catch {
        if (controller.signal.aborted) return
        completed.current.push({ included: false })
      }
    }
    if (controller.signal.aborted) return
    if (completed.current.some((p) => p.capture)) review(completed.current)
    else {
      warn('We couldn’t check these photos. Your selection is still here. Please try again.')
      setPhase('choose')
    }
  }
  return (
    <>
      {!live && (
        <View style={{ display: active ? 'flex' : 'none', gap: split ? 4 : 10 }}>
          <View style={spread}>
            <Back label="Back to selection" on={done} />
            <T f="m" color={muted} size={14}>
              {stamp(current)}
            </T>
          </View>
          <View style={split ? [row, { gap: 16 }] : { gap: 10 }}>
            <div
              style={{
                position: 'relative',
                flex: split ? 1 : undefined,
                height: split ? Math.max(100, height - 220) : Math.max(128, Math.min(height - 336, 398)),
                backgroundColor: tile,
                borderRadius: 16,
                overflow: 'hidden',
              }}
            >
              <video
                ref={video}
                muted
                playsInline
                disablePictureInPicture
                disableRemotePlayback
                preload="auto"
                aria-label="Wardrobe video"
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                onTimeUpdate={(e) => {
                  if (active && playing && !e.currentTarget.paused) show(e.currentTarget.currentTime)
                }}
                onPause={(e) => {
                  if (active && playing && e.currentTarget.paused) {
                    play(false)
                    show(e.currentTarget.currentTime)
                  }
                }}
                onEnded={() => play(false)}
              />
              {active && (
                <div style={{ position: 'absolute', bottom: 10, left: 10 }}>
                  <Round
                    label={playing ? 'Pause video' : 'Play video'}
                    icon={playing ? Pause : Play}
                    size={44}
                    on={() => {
                      const player = video.current!
                      if (playing) {
                        player.pause()
                        show(player.currentTime)
                        play(false)
                      } else if (!seeking) {
                        if (player.ended || player.currentTime >= duration - 0.05) player.currentTime = 0
                        warn('')
                        player
                          .play()
                          .then(() => {
                            if (!player.paused) play(true)
                          })
                          .catch((e) => {
                            if (e.name !== 'AbortError') warn('Use the timeline to choose a frame.')
                          })
                      }
                    }}
                  />
                </div>
              )}
            </div>
            <View style={{ gap: split ? 6 : 10, flex: split ? 1 : undefined }}>
              {active && (
                <View style={[row, { gap: 8 }]}>
                  <Round
                    label="Previous moment"
                    size={44}
                    glyph={18}
                    icon={ChevronLeft}
                    on={() => jump(current - 0.25)}
                  />
                  <input
                    aria-label="Video position"
                    type="range"
                    min="0"
                    max={duration}
                    step="0.05"
                    value={current}
                    aria-valuetext={stamp(current)}
                    style={{ flex: 1, accentColor: accent, minWidth: 0, height: 44, margin: 0 }}
                    onChange={(e) => jump(Number(e.target.value))}
                  />
                  <Round
                    label="Next moment"
                    size={44}
                    glyph={18}
                    icon={ChevronRight}
                    on={() => jump(current + 0.25)}
                  />
                </View>
              )}
              <T color={muted} size={14} style={{ lineHeight: 20 }}>
                Pause on a clear view. Each arrow moves a quarter second.
                {replace !== undefined && !frames[replace].included && ' This photo will stay skipped.'}
              </T>
              {(!!error || (blocked && !playing && !seeking)) && (
                <View accessibilityRole="alert">
                  <T color="#904530" size={14}>
                    {error || 'Photo ' + (match + 1) + ' already uses this moment.'}
                  </T>
                </View>
              )}
            </View>
          </View>
        </View>
      )}
      {active ? (
        <SheetFooter>
          <Action
            icon={Camera}
            label={changing ? 'Replace photo' : 'Use this photo'}
            on={useMoment}
            disabled={playing || seeking || blocked || !!error}
          />
        </SheetFooter>
      ) : phase === 'loading' ? (
        <>
          <View style={[center, { paddingVertical: 25, gap: 16 }]} accessibilityLiveRegion="polite">
            <View style={[center, { width: 60, height: 60, backgroundColor: lilac, borderRadius: 22 }]}>
              <Film color={accent} size={27} />
            </View>
            <View style={{ gap: 5, alignItems: 'center' }}>
              <T f="s" size={18}>
                Finding clear moments…
              </T>
              <T color={muted} size={14}>
                On this device · {Math.round(progress * 100)}%
              </T>
            </View>
            <View
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
              style={{
                alignSelf: 'stretch',
                height: 6,
                borderRadius: 5,
                overflow: 'hidden',
                backgroundColor: lilac,
              }}
            >
              <View
                style={{
                  height: 6,
                  width: (progress * 100 + '%') as `${number}%`,
                  backgroundColor: accent,
                }}
              />
            </View>
          </View>
          <Action label="Cancel" secondary on={() => change()} />
        </>
      ) : phase === 'sending' ? (
        <PhotoProgress
          status={'Checking photo ' + (index + 1) + ' of ' + selected.length}
          preview={selected[index]?.original}
          progress={{ current: index + 1, total: selected.length }}
          resume={batchCheck.resume}
          cancel={stop}
        />
      ) : (
        <VideoSelection
          frames={frames}
          change={() => confirmDiscard(() => change())}
          toggle={toggle}
          pick={live ? undefined : pick}
          analyze={analyze}
          error={error}
        />
      )}
    </>
  )
}
