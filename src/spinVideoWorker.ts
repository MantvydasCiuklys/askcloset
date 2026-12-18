import { renderSpin, type SpinUpdate } from './spinVideoFrames'

// Metro puts this CommonJS helper in the page bundle. The lazy MediaBunny
// chunk needs it in the worker's separate Metro runtime as well.
require('@babel/runtime/helpers/objectWithoutPropertiesLoose')

// Metro's usual web chunk loader inserts a <script>. A classic worker has
// no document, so use the same Metro-provided local paths via importScripts.
const worker = self as unknown as {
  __loadBundleAsync?: (path: string) => Promise<void>
  importScripts: (path: string) => void
  onmessage: (event: MessageEvent<Uint8Array>) => void
  postMessage: (update: SpinUpdate) => void
}
worker.__loadBundleAsync = async (path) => worker.importScripts(path)

worker.onmessage = async ({ data }) => {
  let started = false
  try {
    if (typeof VideoEncoder === 'undefined' || typeof createImageBitmap !== 'function')
      return worker.postMessage({ type: 'unavailable' })
    const canvas = new OffscreenCanvas(1, 1)
    const movie = await renderSpin(data, canvas, new AbortController().signal, (percent) => {
      started = true
      worker.postMessage({ type: 'progress', percent })
    })
    worker.postMessage({ type: 'done', movie })
  } catch {
    // A worker can lack WebGL or the encoders available in the window.
    worker.postMessage({ type: started ? 'failed' : 'unavailable' })
  }
}
