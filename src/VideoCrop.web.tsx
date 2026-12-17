import React, { useRef } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react-native'
import { Tap, T, accent, center, muted, row, spread, tile } from './ui'
import type { ClipCrop } from './videoFrames'

const whole: ClipCrop = { x: 0.5, y: 0.5, zoom: 1 }

function limit(crop: ClipCrop) {
  const margin = 0.5 / crop.zoom
  const bound = (n: number) => Math.min(1 - margin, Math.max(margin, n))
  return { zoom: crop.zoom, x: bound(crop.x), y: bound(crop.y) }
}

// The crop center is stored in original, unrotated video coordinates. The
// four arrows always move the visible garment in the indicated direction.
function move(crop: ClipCrop, turns: number, dx: number, dy: number) {
  for (let i = 0; i < turns; i++) [dx, dy] = [dy, -dx]
  const { x, y, zoom } = crop
  return limit({ zoom, x: x - dx / zoom, y: y - dy / zoom })
}

type Props = {
  crop?: ClipCrop
  turns: number
  change: (crop: ClipCrop) => void
}

export function VideoWindow({
  children,
  crop = whole,
  editing,
  change,
  turns,
  width,
  height,
  ratio,
}: Props & {
  children: React.ReactNode
  editing: boolean
  width: number
  height: number
  ratio: number
}) {
  const drag = useRef<{ id: number; x: number; y: number; from: ClipCrop } | undefined>(undefined)
  const side = turns % 2 === 1
  const videoWidth = Math.min(side ? height : width, (side ? width : height) * ratio)
  const zoomable = editing && crop.zoom > 1
  return (
    <div
      style={{
        display: 'block',
        position: 'absolute',
        left: '50%',
        top: '50%',
        overflow: 'hidden',
        width: videoWidth,
        height: videoWidth / ratio,
        transform: 'translate(-50%,-50%) rotate(' + turns * 90 + 'deg)',
        cursor: zoomable ? 'grab' : undefined,
        touchAction: zoomable ? 'none' : 'auto',
        userSelect: 'none',
      }}
      onPointerDown={(e) => {
        if (!zoomable || !e.isPrimary || e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: crop }
      }}
      onPointerMove={(e) => {
        const start = drag.current
        if (!zoomable || !start || start.id !== e.pointerId) return
        const box = e.currentTarget.getBoundingClientRect()
        if (!box.width || !box.height) return
        change(
          move(start.from, turns, (e.clientX - start.x) / box.width, (e.clientY - start.y) / box.height),
        )
      }}
      onLostPointerCapture={() => {
        drag.current = undefined
      }}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          transformOrigin: '0 0',
          transform:
            'translate(' +
            (0.5 - crop.x * crop.zoom) * 100 +
            '%,' +
            (0.5 - crop.y * crop.zoom) * 100 +
            '%) scale(' +
            crop.zoom +
            ')',
        }}
      >
        {children}
      </div>
      {editing && (
        <div
          aria-hidden
          style={{
            position: 'absolute',
            inset: 0,
            border: '1px solid #ffffffcc',
            background:
              'linear-gradient(to right, transparent calc(100% - 1px), #ffffff44 0) 0 0 / 33.33333% 100%, linear-gradient(to bottom, transparent calc(100% - 1px), #ffffff44 0) 0 0 / 100% 33.33333%',
            pointerEvents: 'none',
          }}
        />
      )}
    </div>
  )
}

const directions = [
  ['left', ArrowLeft, -1, 0],
  ['up', ArrowUp, 0, -1],
  ['down', ArrowDown, 0, 1],
  ['right', ArrowRight, 1, 0],
] as const

export function VideoCrop({ crop = whole, turns, change, maximum }: Props & { maximum: number }) {
  const reset = crop.zoom === 1
  const { height, width } = useWindowDimensions()
  const short = width >= 540 && height < 510
  return (
    <View style={{ gap: short ? 3 : 7 }}>
      <View style={spread}>
        <T size={15} f="s">
          Zoom · {Math.round(crop.zoom * 100)}%
        </T>
        <Tap
          on={() => change(whole)}
          label="Reset crop"
          disabled={reset}
          style={[center, { minHeight: 34 }]}
        >
          <T size={14} color={accent} f="s">
            Reset crop
          </T>
        </Tap>
      </View>
      <input
        type="range"
        min={1}
        max={maximum}
        step={0.05}
        value={crop.zoom}
        aria-label="Video zoom"
        aria-valuetext={Math.round(crop.zoom * 100) + ' percent'}
        onChange={(e) => change(limit({ ...crop, zoom: Number(e.currentTarget.value) }))}
        style={{ margin: 0, height: 36, width: '100%', accentColor: accent, cursor: 'pointer' }}
      />
      <View style={[row, { gap: 8 }]}>
        {directions.map(([label, Icon, x, y]) => {
          const next = move(crop, turns, x * 0.05, y * 0.05)
          return (
            <Tap
              key={label}
              label={'Move video ' + label}
              on={() => change(next)}
              disabled={next.x === crop.x && next.y === crop.y}
              style={[center, { borderRadius: 12, minHeight: 42, backgroundColor: tile, flex: 1 }]}
            >
              <Icon size={18} color={accent} />
            </Tap>
          )
        })}
      </View>
      <T size={14} color={muted} style={{ lineHeight: 19 }}>
        {short
          ? height < 356
            ? 'Zoom and drag to center one item.'
            : 'Zoom and drag to center the item. Check that the full turn fits.'
          : (reset ? 'Zoom in, then drag to center one piece. ' : 'Drag to center the piece. ') +
            'Use the timeline to check the full turn. The crop stays fixed.'}
      </T>
    </View>
  )
}
