// Lazy web-only exporter. This module receives just the GLB. Neither the
// capture frames nor the live camera background enter the exported movie.
import {
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  WebMOutputFormat,
  canEncodeVideo,
} from 'mediabunny'
import { decodeAtlas, readGarmentModel } from './garmentModel'

const side = 720
const frameRate = 24
const frameCount = 6 * frameRate

export type SpinMovie = { file: Blob; extension: 'mp4' | 'webm' }

async function codecForDevice() {
  for (const codec of ['avc', 'vp9', 'vp8'] as const)
    if (await canEncodeVideo(codec, { width: side, height: side, frameRate, quality: QUALITY_HIGH }))
      return codec
  throw new Error('No available encoder')
}

export async function spinVideo(
  bytes: Uint8Array,
  signal: AbortSignal,
  progress: (percent: number) => void,
): Promise<SpinMovie> {
  const check = () => {
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError')
  }
  check()
  const model = readGarmentModel(bytes)
  const [codec, { spinRenderer }] = await Promise.all([codecForDevice(), import('./garmentStage')])
  check()
  const mp4 = codec === 'avc'
  const output = new Output({
    format: mp4 ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(),
    target: new BufferTarget(),
  })
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = side
  const image = await decodeAtlas(model.atlas)
  let renderer: ReturnType<typeof spinRenderer> | undefined
  try {
    check()
    renderer = spinRenderer(canvas, { model, image })
    const source = new CanvasSource(canvas, { codec, quality: QUALITY_HIGH })
    output.addVideoTrack(source, { frameRate })
    await output.start()
    // Sample an exact revolution using video timestamps. A slower phone
    // takes longer to render but produces the same seamless six-second loop.
    for (let i = 0; i < frameCount; i++) {
      check()
      renderer.draw((-2 * Math.PI * i) / frameCount)
      await source.add(i / frameRate, 1 / frameRate)
      if (i % 4 === 3) {
        progress(Math.round((99 * (i + 1)) / frameCount))
        await new Promise<void>((resolve) => setTimeout(resolve, 0))
      }
    }
    check()
    source.close()
    await output.finalize()
    check()
    const data = output.target.buffer
    if (!data?.byteLength) throw new Error('Empty movie')
    return {
      file: new Blob([data], { type: mp4 ? 'video/mp4' : 'video/webm' }),
      extension: mp4 ? 'mp4' : 'webm',
    }
  } finally {
    renderer?.dispose()
    if ('close' in image) image.close()
    canvas.width = canvas.height = 0
    if (output.state === 'started') await output.cancel().catch(() => {})
  }
}
