import React, { useEffect, useRef, useState } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { Maximize2, Pause, Play } from 'lucide-react-native'
import { useReducedMotion } from './motion'
import { spinFrames, spinRate, spinSeconds, spinSize } from './spinSession'
import { Round, T, accent, muted, row, tile } from './ui'

type Player = HTMLVideoElement & { webkitEnterFullscreen?: () => void }

type Props = {
  url: string
  name: string
  size: number
  warning: boolean
}

export function SpinExportPlayer({ url, name, size, warning }: Props) {
  const { width, height } = useWindowDimensions()
  const space = height - (warning ? 44 : 0)
  const reduced = useReducedMotion()
  const video = useRef<Player>(null)
  const [unplayable, setUnplayable] = useState(false)
  const landscape = !unplayable && width >= 480 && height < 510
  const [playing, setPlaying] = useState(false)
  const [frame, setFrame] = useState(0)
  const [canExpand, setCanExpand] = useState(false)

  useEffect(() => {
    const player = video.current
    if (!player) return
    const events = new AbortController()
    const { signal } = events
    const pause = () => player.pause()
    // A native share sheet may hide the page. Keep the finished file for
    // when the user returns, but don't play the preview in the background.
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) pause()
      },
      { signal },
    )
    window.addEventListener('pagehide', pause, { signal })
    document.addEventListener(
      'fullscreenchange',
      () => {
        player.controls = document.fullscreenElement === player
      },
      { signal },
    )
    player.src = url
    setCanExpand(!!document.fullscreenEnabled || !!player.webkitEnterFullscreen)
    return () => {
      events.abort()
      player.pause()
      player.removeAttribute('src')
      player.load()
    }
  }, [url, unplayable])

  useEffect(() => {
    if (reduced) video.current?.pause()
  }, [reduced])

  function toggle() {
    const player = video.current
    if (!player || player.controls) return
    if (!player.paused) return player.pause()
    void player.play().catch((error) => {
      if (error?.name !== 'AbortError') setUnplayable(true)
    })
  }

  function seek(index: number) {
    const player = video.current
    if (!player) return
    player.pause()
    player.currentTime = index / spinRate
    setFrame(index)
  }

  async function expand() {
    const player = video.current
    if (!player) return
    try {
      if (document.fullscreenEnabled) await player.requestFullscreen()
      else player.webkitEnterFullscreen?.()
    } catch {
      setCanExpand(false)
    }
  }

  return (
    <View style={[landscape && row, { gap: 12 }]}>
      {unplayable ? (
        <View
          accessibilityRole="alert"
          style={{ backgroundColor: tile, padding: 14, borderRadius: 14, flexShrink: 1 }}
        >
          <T size={14} color={muted} style={{ lineHeight: 20 }}>
            The preview couldn’t play here. Download your video to watch it on your device.
          </T>
        </View>
      ) : (
        <video
          ref={video}
          aria-label="One full turn of the 3D model"
          autoPlay={!reduced}
          muted
          playsInline
          loop={!reduced}
          disablePictureInPicture
          controlsList="nodownload noremoteplayback"
          preload="auto"
          onClick={toggle}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(event) =>
            setFrame(Math.min(spinFrames - 1, Math.round(event.currentTarget.currentTime * spinRate)))
          }
          onError={() => setUnplayable(true)}
          style={{
            alignSelf: 'center',
            cursor: 'pointer',
            width: landscape
              ? Math.max(128, Math.min(196, space - 166))
              : `min(100%, 46vh, ${Math.max(150, space - 318)}px)`,
            aspectRatio: '1',
            borderRadius: 18,
            backgroundColor: '#F7F5F2',
          }}
        />
      )}
      <View style={{ gap: 4, flex: landscape ? 1 : undefined }}>
        <T f="s" size={17} lines={2}>
          {name || 'Scanned garment'}
        </T>
        <T color={muted} size={14}>
          {spinSeconds} seconds · {spinSize} × {spinSize} · {(size / 1000000).toFixed(1)} MB
        </T>
        {!unplayable && (
          <View style={[row, { gap: 10, marginTop: 6 }]}>
            <Round
              size={44}
              label={playing ? 'Pause video' : 'Play video'}
              on={toggle}
              icon={playing ? Pause : Play}
            />
            <input
              type="range"
              aria-label="Video position"
              aria-valuetext={`${(frame / spinRate).toFixed(2)} seconds of ${spinSeconds}`}
              min={0}
              max={spinFrames - 1}
              step={1}
              value={frame}
              onChange={(event) => seek(Number(event.currentTarget.value))}
              style={{
                flex: 1,
                minWidth: 0,
                height: 44,
                margin: 0,
                accentColor: accent,
                cursor: 'pointer',
              }}
            />
            {canExpand && <Round size={44} label="Full screen video" on={expand} icon={Maximize2} />}
          </View>
        )}
      </View>
    </View>
  )
}
