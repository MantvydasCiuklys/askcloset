import { useEffect, useState, type RefObject } from 'react'
import { hintSize, framingHint, type TurnHint } from './turnHint'

const messages = {
  edges: 'Leave a little more room around the edges. Keep the whole piece inside the outline.',
  closer: 'Move a little closer so the garment fills more of the outline.',
  light: 'Try a brighter spot. Soft, even light helps separate the fabric from the background.',
}

export function useTurnHint(player: RefObject<HTMLVideoElement | null>, ready: boolean) {
  const [hint, show] = useState<TurnHint>()
  useEffect(() => {
    if (!ready) {
      show(undefined)
      return
    }
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = hintSize
    const context = canvas.getContext('2d', { willReadFrequently: true, alpha: false })
    if (!context) return
    let last: TurnHint | undefined
    let steady = 0,
      time = -1
    const timer = setInterval(() => {
      const video = player.current
      if (
        !video ||
        video.paused ||
        video.readyState < 2 ||
        !video.videoHeight ||
        time === video.currentTime
      )
        return
      time = video.currentTime
      try {
        context.drawImage(video, 0, 0, hintSize, hintSize)
        const pixels = context.getImageData(0, 0, hintSize, hintSize).data
        const next = framingHint(pixels, video.videoWidth / video.videoHeight)
        // Exposure and autofocus often fluctuate for the first few frames.
        steady = next === last ? steady + 1 : 1
        last = next
        if (steady === 3) show(next)
      } catch {
        clearInterval(timer)
        show(undefined)
      }
    }, 250)
    return () => {
      clearInterval(timer)
      canvas.width = canvas.height = 0
    }
  }, [ready, player])
  return ready && hint ? messages[hint] : undefined
}
