// A video file chooser can still use the system camera in browsers that
// don't expose a live stream. Never ask for permission during this check.
export function cameraOptions(width: number) {
  const phone = width < 600 || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0)
  const live =
    phone &&
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function'
  return { phone, live }
}
