import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ActivityIndicator, View, useWindowDimensions } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import {
  Camera,
  CameraOff,
  Check,
  Images,
  RefreshCw,
  ShieldCheck,
  SwitchCamera,
} from 'lucide-react-native'
import { Action, Sheet, SheetFooter, T, Tap, accent, center, ink, lilac, muted, paper, row } from './ui'
import { cameraOptions } from './cameraOptions'

type Result = ImagePicker.ImagePickerResult
type Request = { finish: (result: Result) => void; signal?: AbortSignal }
const cancelled: Result = { canceled: true, assets: null }
let show: ((request: Request) => void) | undefined

export async function takeStillPhoto(signal?: AbortSignal): Promise<Result> {
  if (signal?.aborted || typeof window === 'undefined') return cancelled
  const present = show
  if (!present || cameraOptions(window.innerWidth).phone)
    return ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 1,
      cameraType: ImagePicker.CameraType.back,
    })
  return new Promise((finish) => present({ finish, signal }))
}

// Keep the camera in the app's modal stack. A second tap must never open a
// second stream or make two callers process the same photo.
export function StillCamera() {
  const [dialog, open] = useState<Request>()
  useLayoutEffect(() => {
    let pending: Request | undefined
    show = (request) => {
      if (pending) return request.finish(cancelled)
      pending = request
      const trigger = document.activeElement
      open({
        signal: request.signal,
        finish: (result) => {
          if (pending !== request) {
            // A system file picker may resolve after cancellation.
            for (const asset of result.assets ?? [])
              if (asset.uri.startsWith('blob:')) URL.revokeObjectURL(asset.uri)
            return
          }
          pending = undefined
          open(undefined)
          request.finish(result)
          // A nested sheet's focus trap reactivates on close. Return to the
          // camera trigger once the underlying sheet is accepting focus.
          if (result.canceled && trigger instanceof HTMLElement)
            requestAnimationFrame(() => {
              if (!pending && trigger.isConnected && !document.hidden && !request.signal?.aborted)
                trigger.focus({ preventScroll: true })
            })
        },
      })
    }
    return () => {
      show = undefined
      pending?.finish(cancelled)
      pending = undefined
    }
  }, [])
  return dialog ? <CameraSheet {...dialog} /> : null
}

type Problem = { title: string; detail: string }

function cameraProblem(error: unknown): Problem {
  const name = error instanceof Error ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return {
      title: 'Camera access is off',
      detail: 'Allow camera access in your browser’s site settings and try again, or choose a photo.',
    }
  if (name === 'NotFoundError' || name === 'OverconstrainedError')
    return {
      title: 'No camera found',
      detail: 'Connect a camera and try again, or choose a photo from your computer.',
    }
  if (name === 'NotReadableError' || name === 'AbortError')
    return {
      title: 'Camera in use',
      detail: 'Close other apps using your camera and try again, or choose a photo.',
    }
  return {
    title: 'Camera unavailable',
    detail: 'Check your camera connection and browser permissions, or choose a photo.',
  }
}

function stop(stream: MediaStream) {
  stream.getTracks().forEach((track) => track.stop())
}

type Phase = 'opening' | 'live' | 'review' | 'encoding' | Problem

function usePhotoCamera({ finish, signal }: Request) {
  const [phase, change] = useState<Phase>('opening')
  const [camera, start] = useState<{ id?: string }>({})
  const [next, setNext] = useState<string>()
  const video = useRef<HTMLVideoElement>(null)
  const frame = useRef<HTMLCanvasElement>(null)
  const release = useRef<() => void>(() => {})

  function close() {
    release.current()
    finish(cancelled)
  }

  useEffect(() => {
    const hide = () => {
      if (document.hidden) close()
    }
    window.addEventListener('pagehide', close)
    document.addEventListener('visibilitychange', hide)
    signal?.addEventListener('abort', close)
    return () => {
      signal?.removeEventListener('abort', close)
      window.removeEventListener('pagehide', close)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [signal, finish])

  useEffect(() => {
    const player = video.current!
    const canvas = frame.current!
    if (signal?.aborted || document.hidden) return close()
    let stream: MediaStream | undefined
    let disposed = false
    const media = navigator.mediaDevices
    const timeout = setTimeout(() => fail(), 25000)
    function dispose() {
      if (disposed) return
      disposed = true
      clearTimeout(timeout)
      media?.removeEventListener?.('devicechange', list)
      if (stream) {
        stream.getVideoTracks()[0]?.removeEventListener('ended', disconnected)
        stop(stream)
      }
      player.pause()
      player.srcObject = null
    }
    release.current = dispose
    function fail(reason?: unknown) {
      if (disposed) return
      dispose()
      change(cameraProblem(reason))
    }
    function disconnected() {
      fail(new DOMException('Camera disconnected', 'NotFoundError'))
    }
    async function list() {
      if (!stream || !media.enumerateDevices) return
      const track = stream.getVideoTracks()[0]
      try {
        const devices = (await media.enumerateDevices()).filter(
          (d) => d.kind === 'videoinput' && d.deviceId,
        )
        if (disposed) return
        const current = track.getSettings?.().deviceId || camera.id
        const index = Math.max(
          0,
          devices.findIndex((device) => device.deviceId === current),
        )
        setNext(devices.length > 1 ? devices[(index + 1) % devices.length].deviceId : undefined)
      } catch {
        // Device listing is optional and should never interrupt a working camera.
      }
    }
    async function connect() {
      if (!media?.getUserMedia) return fail()
      try {
        const source = await media.getUserMedia({
          audio: false,
          video: {
            width: { ideal: 1920 },
            height: { ideal: 1080 },
            ...(camera.id && { deviceId: { exact: camera.id } }),
          },
        })
        // Permission requests can't be aborted. Release late results immediately.
        if (disposed) return stop(source)
        stream = source
        const track = source.getVideoTracks()[0]
        if (!track || track.readyState === 'ended') return disconnected()
        track.addEventListener('ended', disconnected)
        player.srcObject = stream
        await player.play()
        if (disposed) return
        if (!player.videoWidth || !player.videoHeight) return fail()
        clearTimeout(timeout)
        change('live')
        media.addEventListener?.('devicechange', list)
        void list()
      } catch (reason) {
        fail(reason)
      }
    }
    void connect()
    return () => {
      dispose()
      canvas.width = canvas.height = 0
    }
  }, [camera, signal])

  function restart(id?: string) {
    release.current()
    change('opening')
    setNext(undefined)
    start({ id })
  }

  function capture() {
    const player = video.current
    const canvas = frame.current
    if (!player || !canvas || phase !== 'live') return
    try {
      canvas.width = player.videoWidth
      canvas.height = player.videoHeight
      const context = canvas.getContext('2d')
      if (!context || !canvas.width || !canvas.height) throw new Error()
      context.drawImage(player, 0, 0)
      change('review')
    } catch (reason) {
      change(cameraProblem(reason))
    } finally {
      // The captured frame is the only preview. Never leave a live camera
      // running behind the still image or encode rejected frames.
      release.current()
    }
  }

  async function accept(click?: Pick<MouseEvent, 'detail'>) {
    const canvas = frame.current
    if (!canvas || phase !== 'review') return
    // Both actions occupy the same space. A double-click on the shutter
    // must not count as consent to send the newly captured frame.
    if (click && click.detail > 1) return
    change('encoding')
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 1))
      if (frame.current !== canvas || signal?.aborted) return
      if (!blob) throw new Error()
      // Like Expo's library picker, ownership of this temporary URL passes
      // to capture/scan, which revoke it as soon as processing finishes.
      finish({
        canceled: false,
        assets: [
          {
            uri: URL.createObjectURL(blob),
            width: canvas.width,
            height: canvas.height,
            type: 'image',
            mimeType: blob.type,
          },
        ],
      })
    } catch {
      canvas.width = canvas.height = 0
      change({
        title: 'Couldn’t read this photo',
        detail: 'Try again or choose a photo instead.',
      })
    }
  }

  async function choose() {
    release.current()
    try {
      finish(await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 }))
    } catch {
      change({
        title: 'Couldn’t open this photo',
        detail: 'Choose a JPEG or PNG, or try the camera again.',
      })
    }
  }

  return {
    phase,
    frame,
    video,
    close,
    capture,
    choose,
    accept,
    retake: () => restart(camera.id),
    retry: () => restart(),
    flip: next ? () => restart(next) : undefined,
  }
}

function CameraSheet(request: Request) {
  const { width, height } = useWindowDimensions()
  const { phase, frame, video, close, capture, choose, accept, flip, retry, retake } =
    usePhotoCamera(request)
  const [ratio, measure] = useState(16 / 9)
  const review = phase === 'review' || phase === 'encoding'
  const error = typeof phase === 'object' ? phase : undefined
  // Keep the entire uncropped frame visible. On short windows the actions
  // move next to it, so taking a picture never involves scrolling away.
  const sideways = height < 575 && width >= 600
  const maxHeight = Math.max(105, Math.min(420, height - (sideways ? 100 : 289)))
  const previewWidth = maxHeight * ratio
  const sheetWidth = Math.min(702, Math.max(540, previewWidth + (sideways ? 249 : 48)))
  const cue = review
    ? 'Your camera is off. Choose “Use photo” to send this image for analysis.'
    : phase === 'opening'
      ? 'Allow camera access to see a live preview.'
      : 'Keep faces out of frame. Review your photo before sending.'
  const buttons = (
    <View style={[!sideways && row, { gap: sideways ? 8 : 12 }]}>
      <Action
        icon={error || review ? RefreshCw : Images}
        label={error ? 'Try again' : review ? 'Retake' : 'Choose photo'}
        on={error ? retry : review ? retake : choose}
        disabled={phase === 'encoding'}
        style={{ flex: sideways ? undefined : 1, height: sideways ? 44 : 50, paddingHorizontal: 10 }}
        secondary
      />
      <Primary
        label={error ? 'Choose photo' : review ? 'Use photo' : 'Capture photo'}
        icon={error ? Images : review ? Check : Camera}
        disabled={phase === 'opening' || phase === 'encoding'}
        on={error ? choose : review ? accept : capture}
        sideways={sideways}
      />
    </View>
  )
  const tip = (
    <View style={[!sideways && row, { gap: 8, minHeight: 42 }]} accessibilityLiveRegion="polite">
      <View style={[row, { flexShrink: 1, flexGrow: 1, gap: 7 }]}>
        {!sideways && <ShieldCheck size={18} color={accent} />}
        <T size={14} color={muted} style={{ flexShrink: 1, lineHeight: 20 }}>
          {cue}
        </T>
      </View>
      {phase === 'live' && flip && (
        <Tap
          label="Switch camera"
          on={flip}
          style={[
            row,
            center,
            { minHeight: 42, borderRadius: 13, backgroundColor: lilac, gap: 7, paddingHorizontal: 12 },
          ]}
        >
          <SwitchCamera color={accent} size={18} />
          <T f="s" size={14} color={accent}>
            Switch camera
          </T>
        </Tap>
      )}
    </View>
  )
  return (
    <Sheet
      title={error?.title ?? (review ? 'Review photo' : 'Take a photo')}
      width={error ? 490 : sheetWidth}
      close={close}
    >
      {error ? (
        <View accessibilityRole="alert" style={[row, { gap: 14 }]}>
          <View style={[center, { width: 52, height: 52, borderRadius: 26, backgroundColor: lilac }]}>
            <CameraOff color={accent} size={23} />
          </View>
          <T color={muted} style={{ flex: 1, lineHeight: 22 }}>
            {error.detail}
          </T>
        </View>
      ) : (
        <View style={[sideways && row, { justifyContent: 'center', gap: sideways ? 16 : 12 }]}>
          <View
            style={[
              center,
              {
                alignSelf: 'center',
                aspectRatio: ratio,
                width: '100%',
                maxWidth: previewWidth,
                flexShrink: 1,
                borderRadius: 18,
                backgroundColor: '#231e2a',
                overflow: 'hidden',
              },
            ]}
          >
            <video
              ref={video}
              muted
              autoPlay
              playsInline
              disablePictureInPicture
              aria-label="Live camera preview"
              onResize={({ currentTarget: player }) => {
                if (player.videoWidth && player.videoHeight)
                  measure(player.videoWidth / player.videoHeight)
              }}
              style={{
                position: 'absolute',
                display: review ? 'none' : 'block',
                objectFit: 'contain',
                width: '100%',
                height: '100%',
              }}
            />
            <canvas
              ref={frame}
              role="img"
              aria-label="Captured photo"
              style={{
                position: 'absolute',
                display: review ? 'block' : 'none',
                objectFit: 'contain',
                width: '100%',
                height: '100%',
              }}
            />
            {phase === 'live' && (
              <svg
                aria-hidden
                viewBox="0 0 320 180"
                preserveAspectRatio="none"
                style={{
                  position: 'absolute',
                  inset: '5%',
                  width: '90%',
                  height: '90%',
                  pointerEvents: 'none',
                  filter: 'drop-shadow(0 1px 2px #24163380)',
                }}
              >
                <path
                  d="M2 19 V8 Q2 2 8 2 H19 M301 2 H312 Q318 2 318 8 V19 M318 161 V172 Q318 178 312 178 H301 M19 178 H8 Q2 178 2 172 V161"
                  vectorEffect="non-scaling-stroke"
                  stroke={paper}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  fill="none"
                />
              </svg>
            )}
            {phase === 'opening' && <ActivityIndicator color={paper} style={{ position: 'absolute' }} />}
          </View>
          {sideways ? (
            <View style={{ width: 185, gap: 12 }}>
              {tip}
              {buttons}
            </View>
          ) : (
            tip
          )}
        </View>
      )}
      {(!sideways || error) && <SheetFooter>{buttons}</SheetFooter>}
    </Sheet>
  )
}

function Primary({
  label,
  on,
  icon: Icon,
  disabled,
  sideways,
}: {
  label: string
  on: () => void
  icon: typeof Camera
  disabled: boolean
  sideways: boolean
}) {
  const control = useRef<View>(null)
  useEffect(() => {
    if (disabled) return
    const frame = requestAnimationFrame(() => control.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [label, disabled])
  return (
    <Tap
      ref={control}
      label={label}
      on={on}
      disabled={disabled}
      style={[
        row,
        center,
        {
          flex: sideways ? undefined : 1,
          minHeight: sideways ? 44 : 50,
          paddingHorizontal: 10,
          borderRadius: 14,
          gap: 9,
          backgroundColor: ink,
        },
      ]}
      hover={{ backgroundColor: '#433351' }}
    >
      <Icon color={paper} size={19} />
      <T color={paper} f="s">
        {label}
      </T>
    </Tap>
  )
}
