// Neighbouring one-second capture windows never overlap. A missed window
// must lead to a retake, never two copies of the same view in a 3D scan.
export const captureWindow = 450

// A busy page can deliver a timer late even while the camera is presenting
// new frames. Let the first clock to reach the cue advance this turn, and
// keep a real frame from just before it in case both clocks are delayed.
export function scheduleTurnCue(
  video: HTMLVideoElement,
  target: number,
  buffer: () => void,
  due: () => void,
) {
  let active = true
  let frame: number | undefined
  const timers: ReturnType<typeof setTimeout>[] = []
  function cancel() {
    active = false
    for (const timer of timers) clearTimeout(timer)
    if (frame !== undefined) video.cancelVideoFrameCallback?.(frame)
  }
  function finish() {
    if (!active) return
    cancel()
    due()
  }
  const remaining = target - performance.now()
  timers.push(setTimeout(finish, Math.max(1, remaining + 1)))
  if (typeof video.requestVideoFrameCallback === 'function') {
    // At most two extra canvas draws per second, even on a 60 fps camera.
    let before = captureWindow
    const presented = () => {
      if (!active) return
      const left = target - performance.now()
      if (left <= 0) return finish()
      if (left <= before) {
        buffer()
        before = left > 125 ? 125 : 0
      }
      frame = video.requestVideoFrameCallback(presented)
    }
    frame = video.requestVideoFrameCallback(presented)
  } else {
    for (const lead of [420, 125])
      if (remaining > lead) timers.push(setTimeout(() => active && buffer(), remaining - lead))
  }
  return cancel
}
