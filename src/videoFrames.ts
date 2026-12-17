import { captureWindow } from './guidedTimer.ts'

// The same window applies throughout a turn. Center and size are
// fractions of the unrotated source, before any resizing.
export type ClipCrop = { x: number; y: number; zoom: number }

export type FullTurn = {
  start: number
  end: number
  quarterTurns: number
  crop?: ClipCrop
  // Fractions of this trim. An empty array means it was already even.
  moments?: number[]
}

export const frameCount = 17
export const quarterStops = [0, 4, 8, 12, 16]
export const minimumTurn = 1

export const timeAt = ({ start, end, moments }: FullTurn, index: number) =>
  start + (moments?.[index] ?? index / (frameCount - 1)) * (end - start)

export function stamp(seconds: number) {
  const ticks = Math.round(seconds * 10)
  const mins = Math.floor(ticks / 600)
  const rest = ((ticks % 600) / 10).toFixed(1)
  return mins + ':' + rest.padStart(4, '0')
}

const unreadable = 'This video couldn’t be read. Try a short MP4 recorded in H.264.'
const stopped = () => new DOMException('Video closed', 'AbortError')

// Use the browser's own decoder for phone videos. The displayed videoWidth
// and videoHeight already include the orientation in the media metadata.
export function outputSize(video: HTMLVideoElement, maxEdge = 640) {
  const scale = Math.min(1, maxEdge / Math.max(video.videoWidth, video.videoHeight))
  const width = Math.round(video.videoWidth * scale)
  const height = Math.round(video.videoHeight * scale)
  if (Math.min(width, height) < 120)
    throw new Error('Try a higher resolution video in portrait or landscape.')
  return { width, height }
}

const mediaEvents = ['loadedmetadata', 'loadeddata', 'canplay', 'durationchange', 'seeked', 'timeupdate']

function untilReady(
  video: HTMLVideoElement,
  signal: AbortSignal,
  begin: () => void,
  ready: () => boolean,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(stopped())
    const timer = setTimeout(fail, 12000)
    function finish(error?: Error) {
      clearTimeout(timer)
      for (const event of mediaEvents) video.removeEventListener(event, check)
      video.removeEventListener('error', fail)
      signal.removeEventListener('abort', abort)
      if (error) reject(error)
      else resolve()
    }
    function check() {
      if (video.error) fail()
      else if (ready()) finish()
    }
    function fail() {
      finish(new Error(unreadable))
    }
    function abort() {
      finish(stopped())
    }
    signal.addEventListener('abort', abort)
    for (const event of mediaEvents) video.addEventListener(event, check)
    video.addEventListener('error', fail)
    try {
      begin()
      check()
    } catch {
      fail()
    }
  })
}

export async function loadVideo(
  video: HTMLVideoElement,
  url: string,
  signal: AbortSignal,
  mode: 'turn' | 'closet' = 'turn',
) {
  video.defaultMuted = true
  video.muted = true
  video.playsInline = true
  video.setAttribute('webkit-playsinline', '')
  await untilReady(
    video,
    signal,
    () => {
      video.src = url
      video.load()
    },
    () => video.readyState >= 1 && video.videoWidth > 0 && !Number.isNaN(video.duration),
  )
  // Some browser recordings lack a duration header. Seeking to the end of
  // a local blob lets the decoder discover its actual last timestamp.
  if (!Number.isFinite(video.duration)) {
    await untilReady(
      video,
      signal,
      () => {
        video.currentTime = 1e9
      },
      () => Number.isFinite(video.duration),
    )
  }
  if (!Number.isFinite(video.duration)) throw new Error(unreadable)
  if (mode === 'closet' && video.duration < 0.5)
    throw new Error('This clip is too short. Show each garment for about two seconds.')
  if (mode === 'turn' && video.duration < minimumTurn)
    throw new Error('That clip is too short. Record one full turn in 10–20 seconds.')
  outputSize(video)
  return video.duration
}

export function clipPosition(video: HTMLVideoElement, seconds: number) {
  // At exactly duration some decoders present their empty end-of-stream frame.
  return Math.max(0, Math.min(seconds, video.duration - 0.001))
}

export function framePosition(video: HTMLVideoElement, seconds: number) {
  // At a recurring fraction such as 1/30 the decoder can round down
  // to the previous frame. Seek 10 microseconds inside the boundary.
  return clipPosition(video, seconds > 0 ? seconds + 0.00001 : seconds)
}

export async function seekVideo(video: HTMLVideoElement, seconds: number, signal: AbortSignal) {
  const target = framePosition(video, seconds)
  let presented = false
  const token = video.requestVideoFrameCallback?.(() => {
    presented = true
  })
  try {
    await untilReady(
      video,
      signal,
      () => {
        video.currentTime = target
      },
      () => !video.seeking && video.readyState >= 2 && Math.abs(video.currentTime - target) < 0.1,
    )
    // The seeked event can precede the decoded image reaching the canvas.
    // A paused, hidden or unchanged frame may never get a presentation
    // callback. Allow a bounded number of paints in that case.
    await new Promise<void>((resolve, reject) => {
      if (signal.aborted) return reject(stopped())
      let paints = 0
      let frame = requestAnimationFrame(check)
      function check() {
        if (presented || ++paints >= 3) {
          signal.removeEventListener('abort', cancel)
          resolve()
        } else frame = requestAnimationFrame(check)
      }
      function cancel() {
        cancelAnimationFrame(frame)
        reject(stopped())
      }
      signal.addEventListener('abort', cancel, { once: true })
    })
    if (signal.aborted) throw stopped()
  } finally {
    if (token !== undefined) video.cancelVideoFrameCallback?.(token)
  }
}

// Cap the complete set of 17 data URIs below 6.8 MiB, including their
// prefixes. Only noisy frames that exceed their share need recompression.
export function encodeFrame(canvas: HTMLCanvasElement) {
  for (const quality of [0.86, 0.78, 0.7, 0.6, 0.48]) {
    const uri = canvas.toDataURL('image/jpeg', quality)
    if (!uri.startsWith('data:image/jpeg;base64,')) throw new Error(unreadable)
    if (uri.length < 400000) return uri
  }
  throw new Error('These frames are too large. Try filming against a plainer backdrop.')
}

function drawView(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  turn: FullTurn,
  width: number,
  height: number,
) {
  const { crop } = turn
  if (!crop) {
    ctx.drawImage(video, -width / 2, -height / 2, width, height)
    return
  }
  const w = video.videoWidth / crop.zoom,
    h = video.videoHeight / crop.zoom
  const x = Math.max(0, Math.min(video.videoWidth - w, crop.x * video.videoWidth - w / 2))
  const y = Math.max(0, Math.min(video.videoHeight - h, crop.y * video.videoHeight - h / 2))
  ctx.drawImage(video, x, y, w, h, -width / 2, -height / 2, width, height)
}

// Decode one tiny thumbnail at a time. All 17 full-size frames, including
// both endpoints, are still read from the video only at the reviewed times.
export async function balanceTurn(
  video: HTMLVideoElement,
  turn: FullTurn,
  signal: AbortSignal,
  progress: (percent: number) => void,
) {
  const { motionFrame, relativeMotion, turnMoments, sampleSide } = await import('./turnMotion')
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = sampleSide
  const context = canvas.getContext('2d', { alpha: false, willReadFrequently: true })
  if (!context) throw new Error(unreadable)
  const steps = 48
  const center = sampleSide / 2
  context.imageSmoothingQuality = 'high'
  context.translate(center, center)
  context.rotate((turn.quarterTurns * Math.PI) / 2)
  let previous: ReturnType<typeof motionFrame> | undefined
  const movement: number[][] = []
  try {
    for (let i = 0; i <= steps; i++) {
      if (signal.aborted) throw stopped()
      await seekVideo(video, turn.start + ((turn.end - turn.start) * i) / steps, signal)
      drawView(context, video, turn, sampleSide, sampleSide)
      const current = motionFrame(context.getImageData(0, 0, sampleSide, sampleSide).data)
      if (previous) movement.push(relativeMotion(previous, current))
      previous = current
      progress(Math.round((100 * i) / steps))
    }
    return turnMoments(movement, frameCount - 1) ?? []
  } finally {
    canvas.width = canvas.height = 0
  }
}

// The review strip and export use the same video element and timestamps.
// Keep the exact five frames shown in review and only decode the other twelve
// once the user asks for a model.
export async function sampleTurn(
  video: HTMLVideoElement,
  turn: FullTurn,
  signal: AbortSignal,
  review?: string[],
  progress?: (done: number) => void,
) {
  video.pause()
  const { width, height } = outputSize(video)
  const canvas = document.createElement('canvas')
  canvas.width = turn.quarterTurns % 2 ? height : width
  canvas.height = turn.quarterTurns % 2 ? width : height
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) throw new Error('Video capture is unavailable in this browser.')
  context.imageSmoothingQuality = 'high'
  context.translate(canvas.width / 2, canvas.height / 2)
  context.rotate((turn.quarterTurns * Math.PI) / 2)
  const indices = review ? Array.from({ length: frameCount }, (_, index) => index) : quarterStops
  const frames: string[] = []
  try {
    for (const index of indices) {
      const shown = review?.[quarterStops.indexOf(index)]
      if (shown) frames.push(shown)
      else {
        await seekVideo(video, timeAt(turn, index), signal)
        drawView(context, video, turn, width, height)
        frames.push(encodeFrame(canvas))
      }
      progress?.(frames.length)
    }
    return frames
  } finally {
    canvas.width = canvas.height = 0
  }
}

// Frame sizes and privacy boundaries are the same for imported and live video.
// Only the 17 resized stills exist in memory. Camera audio is never requested.
export function liveSampler(video: HTMLVideoElement) {
  const { width, height } = outputSize(video)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) throw new Error('Try recording with your camera app instead.')
  context.imageSmoothingQuality = 'high'
  let last = -1
  let previousFrames = 0
  let buffered: { at: number; time: number; presented: number } | undefined
  function checkFrame() {
    const size = outputSize(video)
    if (size.width !== width || size.height !== height)
      throw new Error('Keep your phone upright in the same position throughout the turn.')
    const presented = video.getVideoPlaybackQuality?.().totalVideoFrames ?? 0
    // On a live stream the playback clock can advance between camera
    // frames. Check the delivered frame count too, where supported.
    if (
      video.readyState < 2 ||
      video.paused ||
      video.currentTime <= last ||
      (presented > 0 && presented === previousFrames)
    )
      throw new Error('The camera paused. Keep this screen open during the scan.')
    return { at: performance.now(), time: video.currentTime, presented }
  }
  return {
    // Keep an early candidate on the existing drawing surface. Only encode
    // the closer view, and never rescue a paused or interrupted camera.
    buffer(target: number) {
      try {
        const candidate = checkFrame()
        const offset = Math.abs(target - candidate.at)
        if (offset > captureWindow || (buffered && offset >= Math.abs(target - buffered.at))) return
        context.drawImage(video, 0, 0, width, height)
        buffered = candidate
      } catch {
        // A transient read failure here can still recover at the cue.
      }
    },
    take(target: number) {
      const current = checkFrame()
      const delay = Math.abs(current.at - target)
      const early = buffered
      buffered = undefined
      const offset = early ? Math.abs(early.at - target) : Infinity
      const chosen =
        early && early.time <= current.time && offset <= captureWindow && offset < delay
          ? early
          : current
      if (chosen === current) {
        if (delay > captureWindow)
          throw new Error('We missed part of the turn. Keep this screen open and try again.')
        context.drawImage(video, 0, 0, width, height)
      }
      last = chosen.time
      previousFrames = chosen.presented
      return encodeFrame(canvas)
    },
    close() {
      buffered = undefined
      canvas.width = canvas.height = 0
    },
  }
}
