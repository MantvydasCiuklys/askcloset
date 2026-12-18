// The same camera, geometry, atlas and encoder settings are used in a worker
// and on browsers that can only render to a canvas on the main thread.
import { decodeAtlas, readGarmentModel } from './garmentModel.ts'
import { spinFrame, spinFrames, spinRate, spinSize } from './spinSession.ts'

export type SpinMovie = { file: Blob; extension: 'mp4' | 'webm' }
export type SpinUpdate =
  | { type: 'progress'; percent: number }
  | { type: 'done'; movie: SpinMovie }
  | { type: 'unavailable' }
  | { type: 'failed' }

function check(signal: AbortSignal) {
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError')
}

// Hidden tabs can stop delivering animation frames. Abort must wake the
// renderer so it can release the encoder and WebGL context immediately.
function nextPaint(signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    let timer: number | undefined
    const frame = requestAnimationFrame(() => {
      timer = window.setTimeout(done, 0)
    })
    function done() {
      cancelAnimationFrame(frame)
      window.clearTimeout(timer)
      signal.removeEventListener('abort', done)
      resolve()
    }
    signal.addEventListener('abort', done, { once: true })
  })
}

// On the main thread, pulling a video frame from a busy WebGL canvas can
// block input until the GPU finishes drawing. Poll an asynchronous fence
// between paints. If the driver doesn't support fences, still yield once.
async function waitForDrawing(context: WebGL2RenderingContext, signal: AbortSignal) {
  const fence = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0)
  const deadline = performance.now() + 15_000
  try {
    if (fence) context.flush()
    do {
      await nextPaint(signal)
      check(signal)
      if (performance.now() > deadline) throw new Error('Drawing timed out')
    } while (fence && context.clientWaitSync(fence, 0, 0) === context.TIMEOUT_EXPIRED)
    if (context.isContextLost()) throw new Error('Interrupted render')
  } finally {
    if (fence) context.deleteSync(fence)
  }
}

async function codecForDevice({ canEncodeVideo, QUALITY_HIGH }: typeof import('mediabunny')) {
  for (const codec of ['avc', 'vp9', 'vp8'] as const) {
    if (
      await canEncodeVideo(codec, {
        width: spinSize,
        height: spinSize,
        frameRate: spinRate,
        quality: QUALITY_HIGH,
      })
    )
      return codec
  }
  throw new Error('No available encoder')
}

export async function renderSpin(
  bytes: Uint8Array,
  canvas: HTMLCanvasElement | OffscreenCanvas,
  signal: AbortSignal,
  progress: (percent: number) => void,
): Promise<SpinMovie> {
  check(signal)
  const model = readGarmentModel(bytes)
  const [media, { spinContext, spinRenderer }] = await Promise.all([
    import('mediabunny'),
    import('./garmentStage'),
  ])
  check(signal)
  const codec = await codecForDevice(media)
  check(signal)
  const mp4 = codec === 'avc'
  const output = new media.Output({
    format: mp4 ? new media.Mp4OutputFormat({ fastStart: 'in-memory' }) : new media.WebMOutputFormat(),
    target: new media.BufferTarget(),
  })
  const image = await decodeAtlas(model.atlas)
  const local = typeof document !== 'undefined'
  let context: WebGL2RenderingContext | undefined
  let renderer: ReturnType<typeof spinRenderer> | undefined
  const stop = () => {
    void output.cancel().catch(() => {})
  }
  try {
    check(signal)
    signal.addEventListener('abort', stop, { once: true })
    canvas.width = canvas.height = spinSize
    // On software WebGL the context, renderer setup and first draw can
    // each be expensive. Let a cancel or page hide interrupt setup too.
    context = spinContext(canvas)
    if (local) await nextPaint(signal)
    check(signal)
    renderer = spinRenderer(canvas, { model, image }, context)
    if (local) await nextPaint(signal)
    check(signal)
    const source = new media.CanvasSource(canvas, {
      codec,
      quality: media.QUALITY_HIGH,
      keyFrameInterval: 1.5,
    })
    output.addVideoTrack(source, { frameRate: spinRate })
    await output.start()
    let last = 0
    for (let i = 0; i < spinFrames; i++) {
      check(signal)
      const frame = spinFrame(i)
      renderer.draw(frame.angle)
      if (local) await waitForDrawing(context, signal)
      await source.add(frame.time, frame.duration)
      check(signal)
      const percent = Math.round((99 * (i + 1)) / spinFrames)
      if (percent !== last) progress(percent)
      last = percent
    }
    check(signal)
    source.close()
    await output.finalize()
    check(signal)
    const data = output.target.buffer
    if (!data?.byteLength) throw new Error('Empty movie')
    return {
      file: new Blob([data], { type: mp4 ? 'video/mp4' : 'video/webm' }),
      extension: mp4 ? 'mp4' : 'webm',
    }
  } finally {
    signal.removeEventListener('abort', stop)
    if (renderer) renderer.dispose()
    else if (context && !context.isContextLost())
      context.getExtension('WEBGL_lose_context')?.loseContext()
    if ('close' in image) image.close()
    canvas.width = canvas.height = 0
    if (output.state !== 'finalized') await output.cancel().catch(() => {})
  }
}
