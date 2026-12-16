import React, { useLayoutEffect, useRef, useState } from 'react'
import { ActivityIndicator, View, useWindowDimensions } from 'react-native'
import { Camera, Minus, Pause, Play, Plus, RotateCcw, ShieldCheck } from 'lucide-react-native'
import type { GarmentStage, Placement } from './garmentStage'
import { useCameraBackdrop } from './useCameraBackdrop.web'
import { cameraOptions } from './cameraOptions'
import { Action, Round, Tap, T, center, accent, ink, muted, row } from './ui'

const starting: Placement = { x: -0.18, y: 0, scale: 0.59, angle: 0 }
type Point = { x: number; y: number }
function bound(value: number) {
  return Math.min(0.43, Math.max(-0.43, value))
}
function resize(scale: number) {
  return Math.min(1.8, Math.max(0.22, scale))
}

// Keep the live camera behind the existing WebGL canvas. The two streams
// are never copied to a common canvas, serialized or saved with the scan.
export function useLiveCompare(stage: GarmentStage | null, available: boolean, label: string) {
  const [mode, setMode] = useState<'closed' | 'about' | 'camera'>('closed')
  const [position, place] = useState(starting)
  const fingers = useRef(new Map<number, Point>())
  const tap = useRef<number | null>(null)
  const surface = useRef<HTMLDivElement>(null)
  const restore = useRef(false)
  const { width, height } = useWindowDimensions()
  const offered = cameraOptions(width).live
  const compact = height < 430
  const active = available && mode !== 'closed'
  const started = active && mode === 'camera'
  function open() {
    stage?.spin(false)
    setMode('about')
  }
  function close() {
    setMode('closed')
    place(starting)
  }
  const camera = useCameraBackdrop(started, close)
  const held = started && camera.state === 'held'
  const live = started && (camera.state === 'live' || held)
  useLayoutEffect(() => {
    if (!available && mode !== 'closed') close()
  }, [available, mode])
  useLayoutEffect(() => {
    // Each step replaces the focused control. Keep keyboard navigation
    // inside the full-screen dialog, including while permission is pending.
    if (!active && !restore.current) return
    restore.current = active
    const panel = surface.current
    const target = panel?.querySelector<HTMLElement>('[role="button"]') ?? panel
    target?.focus({ preventScroll: true })
  }, [active, mode, camera.state])
  useLayoutEffect(() => {
    fingers.current.clear()
    tap.current = null
  }, [width, height, live])
  useLayoutEffect(() => {
    if (!stage || !live) return
    stage.place(position)
  }, [stage, live, position])
  useLayoutEffect(() => {
    if (!stage || !live) return
    return () => {
      stage.place()
    }
  }, [stage, live])

  function move(e: React.PointerEvent<HTMLDivElement>) {
    const pointers = fingers.current
    const prev = pointers.get(e.pointerId)
    if (!prev) return
    const next = { x: e.clientX, y: e.clientY }
    if (tap.current === e.pointerId && Math.hypot(next.x - prev.x, next.y - prev.y) < 8) return
    tap.current = null
    const other = [...pointers.keys()].find((id) => id !== e.pointerId)
    const pivot = other !== undefined ? pointers.get(other) : undefined
    pointers.set(e.pointerId, next)
    const { width: w, height: h } = e.currentTarget.getBoundingClientRect()
    if (!w || !h) return
    const span = (p: Point) => (pivot ? Math.max(16, Math.hypot(pivot.x - p.x, pivot.y - p.y)) : 1)
    const factor = span(next) / span(prev)
    const shift = pivot ? 0.5 : 1
    place((last) => ({
      ...last,
      scale: resize(last.scale * factor),
      x: bound(last.x + (shift * (next.x - prev.x)) / w),
      y: bound(last.y + (shift * (next.y - prev.y)) / h),
    }))
  }
  function finish(e: React.PointerEvent<HTMLDivElement>) {
    const start = fingers.current.get(e.pointerId)
    if (!start) return
    fingers.current.delete(e.pointerId)
    const tapped = tap.current === e.pointerId && e.type === 'pointerup'
    tap.current = null
    if (!tapped || Math.hypot(e.clientX - start.x, e.clientY - start.y) >= 8) return
    const rect = e.currentTarget.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const x = bound((e.clientX - rect.left) / rect.width - 0.5)
    const y = bound((e.clientY - rect.top) / rect.height - 0.5)
    place((last) => ({ ...last, x, y }))
  }
  const intro = mode === 'about'
  const overlay = active ? (
    <>
      {started && (
        <video
          ref={camera.video}
          muted
          autoPlay
          playsInline
          aria-label="Live camera background"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: camera.contain ? 'contain' : 'cover',
            objectPosition: camera.contain ? '68% center' : 'center',
            background: 'radial-gradient(ellipse, #fff, #eeece9)',
            borderRadius: 19,
            opacity: live && !held ? 1 : 0,
          }}
        />
      )}
      {started && (
        <canvas
          ref={camera.still}
          width={0}
          height={0}
          aria-hidden
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            opacity: held ? 1 : 0,
            background: 'radial-gradient(ellipse, #fff, #eeece9)',
            borderRadius: 19,
            pointerEvents: 'none',
          }}
        />
      )}
      {live && (
        <div style={{ position: 'absolute', zIndex: 3, top: 8, left: 8 }}>
          <Tap
            label={held ? 'Resume camera' : 'Hold view'}
            on={held ? camera.retry : camera.hold}
            style={[
              row,
              center,
              { height: 42, paddingHorizontal: 13, gap: 6, borderRadius: 23, backgroundColor: 'white' },
            ]}
          >
            {held ? <Play size={15} color={ink} /> : <Pause size={15} color={ink} />}
            <T size={14} f="m">
              {held ? 'Resume camera' : 'Hold view'}
            </T>
          </Tap>
        </div>
      )}
      {live ? (
        <div
          ref={surface}
          role="group"
          tabIndex={0}
          aria-label={
            'Position ' +
            label +
            ' over the camera. Tap, drag or use arrow keys to move. Pinch or use the size buttons to resize.'
          }
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 2,
            touchAction: 'none',
            cursor: 'move',
            borderRadius: 19,
            userSelect: 'none',
            outlineOffset: -4,
          }}
          onPointerDown={(e) => {
            if (e.button !== 0 || fingers.current.size >= 2) return
            e.currentTarget.setPointerCapture(e.pointerId)
            // Once a second finger touches, neither release can place the piece.
            tap.current = fingers.current.size === 0 ? e.pointerId : null
            fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          }}
          onPointerMove={move}
          onPointerUp={finish}
          onPointerCancel={finish}
          onLostPointerCapture={finish}
          onKeyDown={(e) => {
            if (e.ctrlKey || e.altKey || e.metaKey) return
            if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home'].includes(e.key)) return
            e.preventDefault()
            const x = e.key === 'ArrowLeft' ? -0.05 : e.key === 'ArrowRight' ? 0.05 : 0
            const y = e.key === 'ArrowUp' ? -0.05 : e.key === 'ArrowDown' ? 0.05 : 0
            if (e.key === 'Home') place(starting)
            else place((last) => ({ ...last, x: bound(last.x + x), y: bound(last.y + y) }))
          }}
        />
      ) : (
        <div
          ref={surface}
          tabIndex={-1}
          role="group"
          aria-label={intro ? 'Compare with a real piece. No recording or upload.' : 'Camera access'}
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 2,
            display: 'grid',
            alignItems: 'center',
            overflow: 'auto',
            paddingInline: 14,
          }}
        >
          <View
            style={[
              center,
              {
                gap: compact ? 8 : 16,
                paddingVertical: 12,
                maxWidth: 360,
                width: '100%',
                alignSelf: 'center',
                marginHorizontal: 'auto',
              },
            ]}
          >
            {intro ? (
              <>
                {!compact && <Camera color={accent} size={32} />}
                <T size={20} f="s" style={{ textAlign: 'center' }}>
                  Compare with a real piece
                </T>
                <T color={muted} size={15} style={{ textAlign: 'center', lineHeight: 21 }}>
                  Aim at a garment and tap to place the 3D piece beside it. Hold the view to compare
                  hands-free. Scale is approximate.
                </T>
                <View style={[row, center, { gap: 7 }]}>
                  <ShieldCheck size={17} color={muted} />
                  <T color={muted} size={13}>
                    Nothing is saved or uploaded
                  </T>
                </View>
                <Action
                  icon={Camera}
                  label="Use rear camera"
                  on={() => setMode('camera')}
                  style={{ alignSelf: 'stretch' }}
                />
              </>
            ) : camera.state === 'opening' ? (
              <View style={[center, { gap: 12 }]} accessibilityLiveRegion="polite">
                <ActivityIndicator color={accent} />
                <T color={muted}>Opening camera…</T>
              </View>
            ) : (
              <>
                <View accessibilityRole="alert">
                  <T style={{ textAlign: 'center' }}>{camera.message}</T>
                </View>
                <Action label="Retry camera" on={camera.retry} style={{ alignSelf: 'stretch' }} />
              </>
            )}
          </View>
        </div>
      )}
    </>
  ) : available && offered ? (
    <div ref={surface} style={{ position: 'absolute', left: 4, top: 6, zIndex: 2 }}>
      <Tap
        label="Camera view"
        on={open}
        style={[
          row,
          center,
          { height: 42, paddingHorizontal: 13, gap: 7, borderRadius: 23, backgroundColor: 'white' },
        ]}
      >
        <Camera size={17} color={ink} />
        <T size={14} f="m">
          Camera view
        </T>
      </Tap>
    </div>
  ) : null

  const controls = live ? (
    <View style={{ gap: compact ? 0 : 4, paddingTop: compact ? 4 : 10 }}>
      {(!compact || camera.message) && (
        <View accessibilityLiveRegion="polite">
          <T color={muted} size={14} style={{ textAlign: 'center' }}>
            {camera.message ||
              (held
                ? 'Camera off · Drag or pinch the 3D piece'
                : 'Tap or drag to move · Pinch to resize')}
          </T>
        </View>
      )}
      <View style={[row, { gap: 9, paddingHorizontal: 4 }]}>
        <T size={14} f="m">
          Turn
        </T>
        <input
          type="range"
          min={0}
          max={360}
          step={1}
          value={Math.round((position.angle * 180) / Math.PI)}
          aria-label="Turn garment"
          aria-valuetext={Math.round((position.angle * 180) / Math.PI) + ' degrees'}
          onChange={(e) => {
            const angle = (Number(e.currentTarget.value) * Math.PI) / 180
            place((last) => ({ ...last, angle }))
          }}
          style={{ accentColor: accent, minWidth: 0, margin: 0, height: 44, flex: 1 }}
        />
        <View style={[row, { borderRadius: 22, backgroundColor: 'white' }]}>
          <Round
            plain
            label="Make smaller"
            on={() => place((last) => ({ ...last, scale: resize(last.scale / 1.21) }))}
            icon={Minus}
            size={42}
            glyph={17}
          />
          <Round
            plain
            label="Make larger"
            on={() => place((last) => ({ ...last, scale: resize(last.scale * 1.21) }))}
            icon={Plus}
            size={42}
            glyph={17}
          />
        </View>
        <Round
          label="Reset position"
          icon={RotateCcw}
          plain
          size={42}
          glyph={17}
          on={() => place(starting)}
        />
      </View>
    </View>
  ) : null
  return {
    active,
    live,
    open,
    close,
    overlay,
    controls,
    shortcut: offered && Math.min(width, height) < 600,
  }
}
