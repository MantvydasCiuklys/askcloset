// The server names a wait when one account sends a lot at once. Short waits are
// part of a large import, so sit them out. The caller's deadline still applies.
const patience = 10

const pause = (seconds: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer)
      reject(signal.reason ?? new Error('Request cancelled.'))
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', stop)
      resolve()
    }, seconds * 1000)
    signal.addEventListener('abort', stop, { once: true })
  })

const waitFor = (response: Response) =>
  response.status === 429 ? Number(response.headers.get('retry-after')) || 0 : 0

export async function sendPatiently(
  send: () => Promise<Response>,
  signal: AbortSignal,
  sleep = pause,
): Promise<Response> {
  for (;;) {
    const response = await send()
    const seconds = waitFor(response)
    if (!seconds || seconds > patience) return response
    await sleep(seconds, signal)
  }
}

// An hourly allowance is used up. Trying again in a moment would not help.
export const overLimit = (response: Response) => waitFor(response) > patience
