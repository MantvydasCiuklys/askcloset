import React, { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ArrowLeft, Camera, CameraOff, Check, RefreshCw, Undo2 } from 'lucide-react-native'
import { createSteadyCapture, type SteadyResult } from './steadyCapture'
import { grabStill, photoLimit, type Still } from './videoCloset.web'
import {
  Action,
  SheetFooter,
  T,
  Tap,
  accent,
  center,
  muted,
  row,
  spread,
  useSheetDismiss,
  useSheetWidth,
  useUnsavedSheet,
} from './ui'

type Props = { back: () => void; review: (photos: Still[]) => void }
type CameraState = { phase: 'opening' | 'ready' | 'full' } | { phase: 'paused'; message: string }
type Cue = SteadyResult | { status: 'removed'; progress: 0 }
const aim: Cue = { status: 'aim', progress: 0 }
const prompts = {
  aim: 'Frame one item',
  steady: 'Hold steady',
  hold: 'Keep still',
  capture: 'Photo taken',
  next: 'Show the next item',
  dark: 'Find more light',
  removed: 'Photo removed',
}

function cameraError(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'SecurityError')
      return 'Allow camera access in your browser, or go back to choose a video.'
    if (error.name === 'NotReadableError') return 'Close other camera apps, then try again.'
  }
  return 'Rear camera unavailable. Go back to choose a video or try again.'
}

function stop(stream: MediaStream) {
  stream.getTracks().forEach((track) => track.stop())
}

function useLivePhotos() {
  const player = useRef<HTMLVideoElement>(null)
  const active = useRef<{ close: () => void; snap: () => void } | null>(null)
  const [attempt, restart] = useState(0)
  const [camera, setCamera] = useState<CameraState>({ phase: 'opening' })
  const [cue, setCue] = useState<Cue>(aim)
  const [detector] = useState(createSteadyCapture)
  const origin = useRef<number | null>(null)
  const feedbackUntil = useRef(0)
  // The sampler and the buttons must agree on the latest shot even before a
  // render commits, particularly for an undo or review during auto-capture.
  const current = useRef<Still[]>([])
  const [photos, render] = useState<Still[]>([])
  function update(next: Still[]) {
    current.current = next
    render(next)
  }

  useEffect(() => {
    const video = player.current!
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true })
    let closed = false
    let stream: MediaStream | undefined
    let poll: number | undefined
    let deadline: number | undefined
    let lastFrame = 0
    let lastTime = -1

    function close() {
      if (closed) return
      closed = true
      active.current = null
      window.clearTimeout(deadline)
      window.clearInterval(poll)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', interrupted)
      video.removeEventListener('error', interrupted)
      if (stream) {
        stream.getTracks().forEach((track) => {
          track.removeEventListener('ended', interrupted)
          track.removeEventListener('mute', interrupted)
        })
        stop(stream)
      }
      video.pause()
      video.srcObject = null
      canvas.width = canvas.height = 0
      detector.resetMotion()
    }

    function pause(message: string) {
      if (closed) return
      close()
      setCamera({ phase: 'paused', message })
    }
    function interrupted() {
      pause('Keep this screen open while taking photos.')
    }
    function visibility() {
      if (document.hidden) interrupted()
    }
    function idle() {
      window.clearTimeout(deadline)
      deadline = window.setTimeout(() => pause('A minute passed without a new photo.'), 60_000)
    }

    // Read only a small thumbnail of each distinct video frame. The full
    // resolution canvas exists just for the chosen still, inside grabStill.
    function sample(manual = false) {
      if (closed || !stream || !ctx || current.current.length >= photoLimit) return
      const now = performance.now()
      const track = stream.getVideoTracks()[0]
      if (document.hidden || track?.readyState !== 'live' || track.muted) return interrupted()
      if (now - lastFrame > 4_000) return interrupted()
      if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return
      if (video.currentTime === lastTime && !manual) return
      lastTime = video.currentTime
      lastFrame = now
      // Ignore a second tap that races the check mark after auto-capture.
      if (now < feedbackUntil.current) return
      try {
        const scale = 120 / Math.max(video.videoWidth, video.videoHeight)
        const w = Math.max(12, Math.round(video.videoWidth * scale))
        const h = Math.max(12, Math.round(video.videoHeight * scale))
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w
          canvas.height = h
          detector.resetMotion()
        }
        ctx.drawImage(video, 0, 0, w, h)
        origin.current ??= now
        const frame = {
          width: w,
          height: h,
          pixels: ctx.getImageData(0, 0, w, h).data,
          time: (now - origin.current) / 1000,
        }
        const result = detector.update(frame)
        if (!manual && result.status !== 'capture') {
          setCue((old) =>
            old.status === result.status && old.progress === result.progress ? old : result,
          )
          return
        }
        const shot = grabStill(video, frame.time)
        detector.accept(frame)
        update([...current.current, shot])
        setCue({ status: 'capture', progress: 1 })
        feedbackUntil.current = now + 750
        if (current.current.length === photoLimit) {
          close()
          setCamera({ phase: 'full' })
        } else idle()
      } catch {
        pause('Couldn’t take this photo. Try again against a plain background.')
      }
    }

    async function open() {
      if (document.hidden) return interrupted()
      if (!ctx || !navigator.mediaDevices?.getUserMedia) return pause(cameraError(null))
      deadline = window.setTimeout(
        () => pause('Camera timed out. Check your camera permission.'),
        22_000,
      )
      try {
        const camera = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { exact: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 960 },
            frameRate: { ideal: 24, max: 30 },
          },
        })
        // Browser permission prompts can outlive the sheet or the timeout.
        if (closed) return stop(camera)
        stream = camera
        const track = camera.getVideoTracks()[0]
        if (!track || document.hidden) return interrupted()
        track.addEventListener('ended', interrupted)
        video.srcObject = camera
        await video.play()
        if (closed) return
        track.addEventListener('mute', interrupted)
        lastFrame = performance.now()
        setCamera({ phase: 'ready' })
        idle()
        poll = window.setInterval(sample, 1000 / 6)
      } catch (e) {
        pause(cameraError(e))
      }
    }

    active.current = { close, snap: () => sample(true) }
    window.addEventListener('pagehide', interrupted)
    document.addEventListener('visibilitychange', visibility)
    video.addEventListener('error', interrupted)
    // Avoid a second permission request if the mount is immediately cancelled.
    queueMicrotask(() => {
      if (!closed) void open()
    })
    return close
  }, [attempt, detector])

  function undo() {
    if (!current.current.length) return
    detector.undo()
    update(current.current.slice(0, -1))
    feedbackUntil.current = performance.now() + 1300
    setCue({ status: 'removed', progress: 0 })
    if (camera.phase === 'full') setCamera({ phase: 'paused', message: 'Resume to take another photo.' })
  }
  function resume() {
    feedbackUntil.current = 0
    setCue(aim)
    setCamera({ phase: 'opening' })
    restart((n) => n + 1)
  }
  function finish() {
    active.current?.close()
    return current.current
  }
  function pauseForExit() {
    if (!active.current) return
    active.current.close()
    setCamera({ phase: 'paused', message: 'Resume to keep scanning or review your photos.' })
  }
  return {
    player,
    camera,
    cue,
    photos,
    undo,
    resume,
    finish,
    pauseForExit,
    snap: () => active.current?.snap(),
  }
}

export function LiveWardrobe({ back, review }: Props) {
  const { player, camera, cue, photos, undo, resume, finish, pauseForExit, snap } = useLivePhotos()
  const { width, height } = useWindowDimensions()
  const safe = useSafeAreaInsets()
  const landscape = width >= 490 && height < 530
  const narrowControls = landscape && width < 610
  useSheetWidth(landscape ? 630 : undefined)
  const count = photos.length
  const confirmDiscard = useUnsavedSheet(count > 0, 'the photos from this live scan')
  function leave() {
    // Neither the camera nor auto-capture should run under a discard prompt.
    // Keeping the photos does not grant permission to restart the camera.
    pauseForExit()
    confirmDiscard(back)
  }
  useSheetDismiss(count ? leave : undefined)
  const last = photos[count - 1]
  const ready = camera.phase === 'ready'
  const full = camera.phase === 'full'
  const paused = camera.phase === 'paused'
  const taken = cue.status === 'capture'
  const gap = landscape ? (height < 350 ? 3 : 8) : 10
  const size = landscape
    ? Math.max(166, height * 0.91 - 120)
    : Math.min(520, Math.max(140, height * 0.91 - 282 - safe.bottom))

  const header = (
    <View style={spread}>
      <Tap
        label="Back to video import"
        on={leave}
        style={[row, { gap: 4, minWidth: 44, minHeight: 44 }]}
      >
        <ArrowLeft size={18} color={accent} />
        {!narrowControls && (
          <T f="s" color={accent} size={14}>
            Back
          </T>
        )}
      </Tap>
      <View accessibilityLiveRegion="polite" style={[row, { gap: 7 }]}>
        {last && (
          <img
            src={last.original}
            alt=""
            style={{ width: 28, height: 35, objectFit: 'cover', borderRadius: 6 }}
          />
        )}
        <T size={15} f="s">
          {count} of {photoLimit}
        </T>
      </View>
      <Tap
        label="Undo last photo"
        on={undo}
        disabled={!count}
        style={[row, { gap: 5, minWidth: 44, minHeight: 44, justifyContent: 'flex-end' }]}
      >
        <Undo2 size={18} color={accent} />
        {!narrowControls && (
          <T f="s" size={14} color={accent}>
            Undo
          </T>
        )}
      </Tap>
    </View>
  )
  const preview = (
    <div
      key="camera"
      style={{
        height: size,
        flex: landscape ? 1 : undefined,
        position: 'relative',
        overflow: 'hidden',
        borderRadius: 18,
        backgroundColor: '#211e27',
      }}
    >
      <video
        ref={player}
        aria-label="Live wardrobe camera"
        muted
        playsInline
        disablePictureInPicture
        disableRemotePlayback
        style={{ width: '100%', height: '100%', display: 'block', objectFit: 'contain' }}
      />
      {(paused || full) && last && (
        <img
          alt="Last captured item"
          src={last.original}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            opacity: paused ? 0.3 : 1,
          }}
        />
      )}
      {ready || full ? (
        <View style={[center, { position: 'absolute', bottom: 20, left: 0, right: 0 }]}>
          <View
            style={[
              row,
              {
                gap: 6,
                borderRadius: 20,
                backgroundColor: taken || full ? '#245745' : 'rgba(29,23,39,.88)',
                paddingHorizontal: 13,
                paddingVertical: 8,
              },
            ]}
          >
            {(taken || full) && <Check size={16} color="white" />}
            <T f="s" size={14} color="white" style={{ textAlign: 'center' }}>
              {full ? 'All photos taken' : prompts[cue.status]}
            </T>
          </View>
          {ready && (cue.status === 'hold' || taken) && (
            <div
              aria-hidden
              style={{
                width: '68%',
                height: 5,
                borderRadius: 5,
                overflow: 'hidden',
                position: 'absolute',
                bottom: -11,
                backgroundColor: 'rgba(30,24,42,.66)',
              }}
            >
              <div
                style={{
                  width: cue.progress * 100 + '%',
                  height: '100%',
                  backgroundColor: taken ? '#92edc4' : '#ecdfff',
                  transition: 'width 150ms linear',
                }}
              />
            </div>
          )}
        </View>
      ) : (
        <View
          accessibilityRole={paused ? 'alert' : undefined}
          style={[center, { position: 'absolute', inset: 0, padding: 14, gap: 9 }]}
        >
          {paused ? <CameraOff size={25} color="white" /> : <ActivityIndicator color="white" />}
          <T f="s" size={16} color="white" style={{ textAlign: 'center' }}>
            {paused ? 'Camera closed' : 'Opening camera…'}
          </T>
          {camera.phase === 'paused' && (
            <T size={14} color="white" style={{ textAlign: 'center', lineHeight: 19 }}>
              {camera.message}
            </T>
          )}
        </View>
      )}
    </div>
  )
  const guide = (
    <View style={[center, { gap: 2 }]}>
      <T size={14} f="m" style={{ textAlign: 'center' }}>
        {full
          ? 'Ready to review.'
          : paused
            ? count
              ? 'Your photos are still here.'
              : 'No photos saved.'
            : landscape
              ? 'Hold still for one second.'
              : 'Hold still for an automatic photo.'}
      </T>
      <T size={13} color={muted} style={{ textAlign: 'center' }}>
        {landscape ? 'Review before sending.' : 'Only photos you select go to the server.'}
      </T>
    </View>
  )
  const controls = (
    <View style={{ flexDirection: landscape ? 'column' : 'row', gap: landscape ? gap : 9 }}>
      {!full && (
        <Action
          secondary={!paused || !!count}
          icon={paused ? RefreshCw : Camera}
          label={paused ? (count ? 'Resume' : 'Try again') : 'Take photo'}
          disabled={!paused && (!ready || taken || cue.status === 'removed')}
          on={paused ? resume : snap}
          style={[{ height: landscape ? 44 : 50, paddingHorizontal: 4 }, !landscape && { flex: 1 }]}
        />
      )}
      {(!paused || count > 0) && (
        <Action
          label="Review photos"
          caption={count ? 'Review (' + count + ')' : 'Review'}
          disabled={!count}
          on={() => review(finish())}
          style={[{ height: landscape ? 44 : 50, paddingHorizontal: 4 }, !landscape && { flex: 1 }]}
        />
      )}
    </View>
  )

  return landscape ? (
    <View style={[row, { gap: 12, alignItems: 'stretch' }]}>
      {preview}
      <View style={{ width: narrowControls ? 184 : 236, justifyContent: 'space-between', gap }}>
        {header}
        {guide}
        {controls}
      </View>
    </View>
  ) : (
    <View style={{ gap }}>
      {header}
      {preview}
      {guide}
      <SheetFooter>{controls}</SheetFooter>
    </View>
  )
}
