// Fetch resolves when headers arrive. Keep one deadline across authorization,
// uploading the request and receiving the last chunk of a private image or model.
export async function requestWithDeadline(
  send: (signal: AbortSignal) => Promise<Response>,
  milliseconds: number,
  external?: AbortSignal,
): Promise<Response> {
  if (external?.aborted) throw external.reason ?? new Error('Request cancelled.')
  const controller = new AbortController()
  let interrupt!: (reason: unknown) => void
  const interrupted = new Promise<never>((_, reject) => {
    interrupt = reject
  })
  const abort = () => {
    controller.abort()
    interrupt(controller.signal.reason ?? new Error('Request cancelled.'))
  }
  const timer = setTimeout(abort, milliseconds)
  external?.addEventListener('abort', abort)
  function release() {
    clearTimeout(timer)
    external?.removeEventListener('abort', abort)
  }

  let reading = false
  try {
    // Session-token providers may not accept a signal. A cancelled request
    // can still return promptly while that provider finishes in the background.
    const response = await Promise.race([interrupted, send(controller.signal)])
    if (controller.signal.aborted) throw controller.signal.reason ?? new Error('Request cancelled.')
    // Native fetch implementations can deliver an already buffered response.
    // Chromium can expose an empty stream for a 204 or 205 even though the
    // Response constructor forbids passing a body with either status.
    if (
      !response.ok ||
      response.status === 204 ||
      response.status === 205 ||
      !response.body?.getReader ||
      typeof ReadableStream === 'undefined'
    )
      return response
    const reader = response.body.getReader()
    const body = new ReadableStream<Uint8Array>({
      start(output) {
        interrupt = (reason) => {
          output.error(reason)
          void reader.cancel(reason).catch(() => {})
        }
      },
      async pull(output) {
        const chunk = await reader.read()
        if (controller.signal.aborted) return
        if (chunk.done) output.close()
        else output.enqueue(chunk.value)
      },
      cancel: (reason) => reader.cancel(reason),
    })
    // Forward chunks with backpressure. Never stage a second copy of the
    // body. The caller still receives a Response with its status and ETag.
    const result = new Response(body, response)
    void reader.closed.then(release, release)
    reading = true
    return result
  } catch (error) {
    // A rejected status may still have a response body in flight.
    controller.abort()
    throw error
  } finally {
    if (!reading) release()
  }
}
