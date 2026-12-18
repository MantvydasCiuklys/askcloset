export const spinSize = 720
export const spinRate = 24
export const spinSeconds = 6
export const spinFrames = spinRate * spinSeconds

// Sample the orbit at video time, not render time. The first frame doubles
// as the end of the last interval, so the loop never pauses at the seam.
export function spinFrame(i: number) {
  return { angle: (-2 * Math.PI * i) / spinFrames, time: i / spinRate, duration: 1 / spinRate }
}

// The preview sheet covers the interactive viewer. Stop scheduling its
// animation while exporting, but keep the user's rotation and zoom intact.
const viewers = new Set<(paused: boolean) => void>()
let holds = 0

export function observeSpinExport(update: (paused: boolean) => void) {
  viewers.add(update)
  if (holds) update(true)
  return () => viewers.delete(update)
}

export function holdSpinViewer() {
  let released = false
  if (++holds === 1) viewers.forEach((update) => update(true))
  return () => {
    if (released) return
    released = true
    if (--holds === 0) viewers.forEach((update) => update(false))
  }
}
