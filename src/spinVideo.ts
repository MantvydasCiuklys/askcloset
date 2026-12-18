// The worker receives only a private copy of the validated garment data.
// The viewer keeps the original buffer, including after cancellation.
import { renderSpin, type SpinMovie, type SpinUpdate } from './spinVideoFrames.ts'
export type { SpinMovie } from './spinVideoFrames.ts'

async function inWorker(
  bytes: Uint8Array,
  signal: AbortSignal,
  progress: (percent: number) => void,
): Promise<SpinMovie | undefined> {
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return
  let worker: Worker
  try {
    worker = new Worker(new URL('./spinVideoWorker', window.location.href), { name: 'AskCloset 360' })
  } catch {
    // Some in-app browsers and content policies disable workers.
    return
  }
  let timer: number | undefined
  let abort: (() => void) | undefined
  try {
    return await new Promise<SpinMovie | undefined>((resolve, reject) => {
      abort = () => reject(new DOMException('Cancelled', 'AbortError'))
      signal.addEventListener('abort', abort, { once: true })
      const failed = () => reject(new Error('Video export interrupted'))
      let started = false
      worker.onmessage = ({ data }: MessageEvent<SpinUpdate>) => {
        if (signal.aborted) return
        window.clearTimeout(timer)
        if (data.type === 'unavailable') return resolve(undefined)
        if (data.type === 'failed') return failed()
        if (data.type === 'done') return resolve(data.movie)
        started = true
        progress(data.percent)
        timer = window.setTimeout(failed, 45_000)
      }
      worker.onerror = (event) => {
        event.preventDefault()
        if (started) failed()
        else resolve(undefined)
      }
      worker.onmessageerror = failed
      timer = window.setTimeout(() => resolve(undefined), 30_000)
      const copy = new Uint8Array(bytes)
      try {
        worker.postMessage(copy, [copy.buffer])
      } catch {
        // A restricted browser may construct a worker but disallow transfers.
        resolve(undefined)
      }
    })
  } finally {
    if (abort) signal.removeEventListener('abort', abort)
    window.clearTimeout(timer)
    worker.onmessage = worker.onerror = worker.onmessageerror = null
    worker.terminate()
  }
}

export async function spinVideo(
  bytes: Uint8Array,
  signal: AbortSignal,
  progress: (percent: number) => void,
): Promise<SpinMovie> {
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError')
  const movie = await inWorker(bytes, signal, progress)
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError')
  if (movie) return movie
  return renderSpin(bytes, document.createElement('canvas'), signal, progress)
}
