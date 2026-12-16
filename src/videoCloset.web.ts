import { type WardrobeFrame, chooseWardrobeFrames } from './wardrobeFrames'
import { clipPosition, encodeFrame, outputSize, seekVideo } from './videoFrames'

export const photoLimit = 8

export type Still = {
  time: number
  original: string
  size: { width: number; height: number }
}

function buffer(width: number, height: number, read = false) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: read })
  if (!ctx) throw new Error('Video capture isn’t available here. Try adding photos instead.')
  ctx.imageSmoothingQuality = 'high'
  return { canvas, ctx }
}

export function grabStill(video: HTMLVideoElement, time: number): Still {
  if (video.readyState < 2 || video.seeking) throw new Error('Wait for the preview to catch up.')
  const size = outputSize(video, 1200)
  const { canvas, ctx } = buffer(size.width, size.height)
  try {
    ctx.drawImage(video, 0, 0, size.width, size.height)
    return { time, original: encodeFrame(canvas), size }
  } finally {
    canvas.width = canvas.height = 0
  }
}

// The camera file never leaves this device. Seek only within the chosen clip,
// once at low resolution, then at photo resolution for the selected moments.
export async function pickStills(
  video: HTMLVideoElement,
  signal: AbortSignal,
  progress: (fraction: number) => void,
) {
  const times = await readMoments(video, signal, progress)
  const stills: Still[] = []
  for (const time of times) {
    await seekVideo(video, time, signal)
    stills.push(grabStill(video, time))
    progress(0.85 + (0.15 * stills.length) / times.length)
  }
  return stills
}

async function readMoments(
  video: HTMLVideoElement,
  signal: AbortSignal,
  progress: (fraction: number) => void,
) {
  const scale = 96 / Math.max(video.videoWidth, video.videoHeight)
  const width = Math.max(1, Math.round(video.videoWidth * scale))
  const height = Math.max(1, Math.round(video.videoHeight * scale))
  const { canvas, ctx } = buffer(width, height, true)
  const thumbnails: WardrobeFrame[] = []
  const steps = Math.max(2, Math.min(239, Math.ceil(video.duration * 4)))
  try {
    for (let i = 0; i <= steps; i++) {
      const time = clipPosition(video, (i * video.duration) / steps)
      await seekVideo(video, time, signal)
      ctx.drawImage(video, 0, 0, width, height)
      thumbnails.push({ time, width, height, pixels: ctx.getImageData(0, 0, width, height).data })
      if (i % 3 === 0 || i === steps) progress((0.85 * i) / steps)
    }
    return chooseWardrobeFrames(thumbnails, photoLimit).map((i) => thumbnails[i].time)
  } finally {
    canvas.width = canvas.height = 0
  }
}
