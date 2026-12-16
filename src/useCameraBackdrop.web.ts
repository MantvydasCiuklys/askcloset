import { useLayoutEffect, useRef, useState } from 'react'

type Status = { state: 'opening' | 'live' | 'held' | 'blocked' | 'lost'; message: string }
const opening: Status = { state: 'opening', message: '' }

function cameraError(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'SecurityError')
      return 'Allow camera access in your browser, then try again.'
    if (error.name === 'NotReadableError') return 'Close other camera apps, then try again.'
  }
  return 'The rear camera is unavailable on this device.'
}

function stop(stream: MediaStream) {
  stream.getTracks().forEach((track) => track.stop())
}

// Copy only the part of the feed already visible behind the 3D model.
// The still lives in this canvas. No object URL, file or image string.
function freezeVisible(player: HTMLVideoElement, still: HTMLCanvasElement) {
  const width = player.clientWidth,
    height = player.clientHeight
  const w = player.videoWidth,
    h = player.videoHeight
  const ctx = still.getContext('2d')
  if (!ctx || !w || !h || !width || !height || player.readyState < 2) return false
  const fit = getComputedStyle(player).objectFit === 'contain'
  const scale = fit ? Math.min(width / w, height / h) : Math.max(width / w, height / h)
  const density = Math.min(window.devicePixelRatio || 1, 1440 / Math.max(width, height))
  still.width = Math.max(1, Math.round(width * density))
  still.height = Math.max(1, Math.round(height * density))
  ctx.scale(still.width / width, still.height / height)
  ctx.drawImage(
    player,
    (width - w * scale) * (fit ? 0.68 : 0.5),
    (height - h * scale) / 2,
    w * scale,
    h * scale,
  )
  return true
}

export function useCameraBackdrop(active: boolean, interrupted: () => void) {
  const video = useRef<HTMLVideoElement>(null)
  const still = useRef<HTMLCanvasElement>(null)
  const pause = useRef<(() => void) | null>(null)
  const onLeave = useRef(interrupted)
  const [status, show] = useState(opening)
  const [contain, fit] = useState(false)
  const [attempt, restart] = useState(0)
  useLayoutEffect(() => {
    onLeave.current = interrupted
  }, [interrupted])

  useLayoutEffect(() => {
    show(opening)
    if (!active) return
    const player = video.current
    const snapshot = still.current
    const events = new AbortController()
    const { signal } = events
    let stream: MediaStream | undefined
    let timer: number | undefined
    let muted: number | undefined
    let layout: ResizeObserver | undefined
    function close() {
      pause.current = null
      events.abort()
      window.clearTimeout(timer)
      window.clearTimeout(muted)
      layout?.disconnect()
      if (stream) {
        stop(stream)
        if (player) {
          player.pause()
          player.srcObject = null
        }
        stream = undefined
      }
    }
    function fail(state: 'lost' | 'blocked', message: string) {
      if (signal.aborted) return
      close()
      show({ state, message })
    }
    function lost() {
      fail('lost', 'The camera stopped. Try again to reconnect.')
    }
    function dispose() {
      if (snapshot) snapshot.width = snapshot.height = 0
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener('pagehide', leave)
      close()
    }
    function leave() {
      dispose()
      onLeave.current()
    }
    function hidden() {
      if (document.hidden) leave()
    }

    async function open() {
      if (signal.aborted) return
      if (document.hidden) return leave()
      if (!player || !navigator.mediaDevices?.getUserMedia) return fail('blocked', cameraError(null))
      timer = window.setTimeout(
        () => fail('blocked', 'Camera timed out. Check your camera permission.'),
        22_000,
      )
      try {
        const camera = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { exact: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 24, max: 30 },
          },
        })
        // A permission prompt may outlive this view or an explicit retry.
        if (signal.aborted) return stop(camera)
        stream = camera
        if (document.hidden) return leave()
        const track = camera.getVideoTracks()[0]
        if (!track || track.readyState !== 'live') return lost()
        if (track.getSettings?.().facingMode === 'user') return fail('blocked', cameraError(null))
        // The camera and the sheet can change orientation on separate
        // frames. Preserve the entire garment while their axes disagree.
        const orient = () => {
          if (!player.videoWidth || !player.videoHeight || signal.aborted) return
          fit(player.videoWidth > player.videoHeight !== player.clientWidth > player.clientHeight)
        }
        layout = new ResizeObserver(orient)
        layout.observe(player)
        player.addEventListener('resize', orient, { signal })
        track.addEventListener('ended', lost, { signal })
        player.addEventListener('error', lost, { signal })
        player.srcObject = camera
        await player.play()
        if (signal.aborted) return
        if (track.readyState !== 'live') return lost()
        // A foreground camera may briefly mute during rotation. Leaving
        // the page, closing the view or ending the track still stops it now.
        const resume = () => {
          window.clearTimeout(muted)
          orient()
          show({ state: 'live', message: '' })
        }
        const suspend = () => {
          window.clearTimeout(muted)
          muted = window.setTimeout(lost, 1200)
        }
        track.addEventListener('mute', suspend, { signal })
        track.addEventListener('unmute', resume, { signal })
        player.addEventListener('pause', lost, { signal })
        window.clearTimeout(timer)
        timer = window.setTimeout(() => fail('lost', 'Camera closed after two minutes.'), 120_000)
        if (track.muted) suspend()
        else resume()
        pause.current = () => {
          if (signal.aborted || !snapshot) return
          try {
            if (freezeVisible(player, snapshot)) {
              // Leave page/visibility cleanup in place, release the camera now.
              close()
              show({ state: 'held', message: '' })
              return
            }
          } catch {
            snapshot.width = snapshot.height = 0
          }
          show({ state: 'live', message: 'Couldn’t hold this view. Try again.' })
        }
      } catch (error) {
        fail('blocked', cameraError(error))
      }
    }
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('pagehide', leave)
    queueMicrotask(open)
    return dispose
  }, [active, attempt])

  function retry() {
    if (active && (status.state === 'blocked' || status.state === 'lost' || status.state === 'held'))
      restart((n) => n + 1)
  }
  return { video, still, contain, ...status, retry, hold: () => pause.current?.() }
}
