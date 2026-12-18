import React, { useEffect, useRef, useState } from 'react'
import { usePhotoLayout } from './usePhotoLayout'
import { ActivityIndicator, View } from 'react-native'
import {
  Brush,
  Check,
  Contrast,
  Eraser,
  Hand,
  Minus,
  Plus,
  Redo2,
  RotateCcw,
  Sparkles,
  Undo2,
} from 'lucide-react-native'
import { Action, SheetFooter, T, Tap, accent, center, ink, muted, row, spread, tile } from './ui'
import type { RetouchProps } from './Retouch'
import { openMask, type Point, type Tool } from './retouchMask'

type Mask = Awaited<ReturnType<typeof openMask>>
type Stroke = { id: number; point: Point; tool: Tool }
const middle = { x: 0, y: 0 }
const modes = { Erase: Eraser, 'Erase area': Sparkles, Restore: Brush, Move: Hand }
const clamp = (v: number, limit: number) => Math.max(-limit, Math.min(limit, v))

export function Retouch({ cutout, restore, onCancel, onApply }: RetouchProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const cursor = useRef<HTMLSpanElement>(null)
  const lens = useRef<HTMLCanvasElement>(null)
  const stroke = useRef<Stroke | null>(null)
  const keys = useRef<Point | null>(null)
  const [mask, setMask] = useState<Mask>()
  const [status, setStatus] = useState<ReturnType<Mask['status']>>()
  const [error, warn] = useState('')
  const [tool, select] = useState<Tool>('Erase')
  const [areaResult, setAreaResult] = useState<boolean>()
  const [size, setSize] = useState(27)
  const [dark, setDark] = useState(false)
  const [zoom, zoomTo] = useState(1)
  const [pan, move] = useState(middle)
  const [width, setWidth] = useState(0)
  const { side, tools, stage, compact, short } = usePhotoLayout('retouch')
  const toolbarWidth = side ? tools : width
  const small = toolbarWidth < 322
  const area = tool === 'Erase area'
  const diameter = area ? 13 : size
  const scale =
    mask && width ? Math.min((width - 26) / mask.width, (stage - 26) / mask.height) * zoom : 1
  const w = (mask?.width ?? 1) * scale
  const h = (mask?.height ?? 1) * scale
  const x = clamp(pan.x, Math.max(0, (w - width + 26) / 2))
  const y = clamp(pan.y, Math.max(0, (h - stage + 26) / 2))
  const empty = status?.empty
  const hint =
    tool === 'Move'
      ? 'Drag the photo, then choose a brush.'
      : tool === 'Restore'
        ? restore
          ? 'Brush faded areas to bring them back.'
          : 'Brush back what you erased.'
        : 'Brush away any leftover background.'

  useEffect(() => {
    const stop = new AbortController()
    setMask(undefined)
    keys.current = null
    lens.current!.style.display = 'none'
    cursor.current!.style.display = 'none'
    setStatus(undefined)
    setAreaResult(undefined)
    select('Erase')
    zoomTo(1)
    move(middle)
    warn('')
    openMask(canvas.current!, cutout, restore, stop.signal)
      .then((surface) => {
        if (!stop.signal.aborted) {
          setMask(surface)
          setStatus(surface.status())
        }
      })
      .catch(() => {
        if (!stop.signal.aborted) warn('We couldn’t open this cutout. Go back and try another photo.')
      })
    return () => {
      stop.abort()
      stroke.current = null
    }
  }, [cutout, restore])

  function edit(action?: () => void) {
    if (!mask || !action || stroke.current) return
    action()
    setAreaResult(undefined)
    setStatus(mask.status())
    warn('')
  }
  function choose(mode: Tool) {
    if (stroke.current) return
    select(mode)
    setAreaResult(undefined)
  }
  function imagePoint(p: Point) {
    return {
      x: (p.x - x - (width - w) / 2) / scale,
      y: (p.y - y - (stage - h) / 2) / scale,
    }
  }
  function eraseArea(p: Point) {
    if (!mask || p.x < 0 || p.x >= width || p.y < 0 || p.y >= stage) return
    setAreaResult(mask.eraseArea(imagePoint(p)))
    setStatus(mask.status())
    warn('')
  }
  function changeZoom(next: number) {
    if (stroke.current) return
    if (next === 1 && tool === 'Move') select('Erase')
    move(next === 1 ? middle : { x: (x * next) / zoom, y: (y * next) / zoom })
    zoomTo(next)
  }
  function paint(p: Point, touch: boolean) {
    const brush = cursor.current!
    brush.style.display = 'block'
    brush.style.transform = 'translate(' + (p.x - diameter / 2) + 'px,' + (p.y - diameter / 2) + 'px)'
    const current = stroke.current
    if (!mask || !current || current.tool === 'Move') return
    const end = imagePoint(p)
    // Area mode uses the lens to aim and makes exactly one edit on release.
    if (current.tool !== 'Erase area')
      mask.paint(imagePoint(current.point), end, size / (2 * scale), current.tool)
    // Keep the area hidden by a fingertip visible in the opposite corner.
    if (touch) {
      const view = lens.current!
      view.style.display = 'block'
      view.style.left = p.x < width / 2 ? 'auto' : '9px'
      view.style.right = p.x < width / 2 ? '9px' : 'auto'
      const ctx = view.getContext('2d')!
      const mid = view.width / 2
      const ratio = Math.min(4, 138 / diameter)
      const half = mid / (ratio * scale)
      ctx.clearRect(0, 0, view.width, view.height)
      ctx.drawImage(
        canvas.current!,
        end.x - half,
        end.y - half,
        half * 2,
        half * 2,
        0,
        0,
        view.width,
        view.height,
      )
      ctx.beginPath()
      ctx.arc(mid, mid, (ratio * diameter) / 2, 0, 2 * Math.PI)
      ctx.lineWidth = 5
      ctx.strokeStyle = ink
      ctx.stroke()
      ctx.lineWidth = 2
      ctx.strokeStyle = 'white'
      ctx.stroke()
    }
  }
  function keypress(e: React.KeyboardEvent<HTMLDivElement>) {
    if (!mask || stroke.current) return
    const key = e.key
    const start = keys.current ?? { x: width / 2, y: stage / 2 }
    if ((e.metaKey || e.ctrlKey) && key.toLowerCase() === 'z') {
      edit(e.shiftKey ? mask.redo : mask.undo)
    } else if (key.startsWith('Arrow')) {
      const dx = Number(key === 'ArrowRight') - Number(key === 'ArrowLeft')
      const dy = Number(key === 'ArrowDown') - Number(key === 'ArrowUp')
      const step = e.shiftKey ? 1 : 8
      if (tool === 'Move') move({ x: x + 2 * step * dx, y: y + 2 * step * dy })
      else {
        keys.current = {
          x: Math.max(0, Math.min(width, start.x + dx * step)),
          y: Math.max(0, Math.min(stage, start.y + dy * step)),
        }
        paint(keys.current, false)
      }
    } else if (tool !== 'Move' && (key === ' ' || key === 'Enter')) {
      if (area) {
        if (!e.repeat) eraseArea(start)
      } else {
        stroke.current = { id: -1, point: start, tool }
        paint(start, false)
        stroke.current = null
        edit(mask.commit)
      }
    } else return
    e.preventDefault()
  }
  function point(e: React.PointerEvent<HTMLDivElement>) {
    const bounds = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - bounds.left, y: e.clientY - bounds.top }
  }
  function begin(e: React.PointerEvent<HTMLDivElement>) {
    if (!mask || stroke.current || !e.isPrimary || e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = point(e)
    stroke.current = { id: e.pointerId, point: p, tool }
    if (tool !== 'Move') paint(p, e.pointerType === 'touch')
  }
  function drag(e: React.PointerEvent<HTMLDivElement>) {
    const current = stroke.current
    if (!mask || !e.isPrimary || (current && current.id !== e.pointerId)) return
    const p = point(e)
    if (current?.tool === 'Move') {
      move({ x: x + p.x - current.point.x, y: y + p.y - current.point.y })
    } else if (tool !== 'Move') paint(p, e.pointerType === 'touch')
    if (current) current.point = p
  }
  function finish(e: React.PointerEvent<HTMLDivElement>) {
    if (stroke.current?.id !== e.pointerId) return
    const active = stroke.current.tool
    if (e.type === 'pointerup' && active !== 'Move' && active !== 'Erase area') drag(e)
    stroke.current = null
    lens.current!.style.display = 'none'
    cursor.current!.style.display = 'none'
    if (active === 'Erase area') {
      if (e.type === 'pointerup') eraseArea(point(e))
    } else edit(mask?.commit)
  }
  function apply() {
    if (!mask || empty || stroke.current || !status?.changed) return
    let uri: string
    try {
      uri = canvas.current!.toDataURL('image/png')
      if (!uri.startsWith('data:image/png;base64,')) throw new Error()
    } catch {
      warn('The cutout couldn’t be saved. Try again or cancel.')
      return
    }
    onApply(uri)
  }
  const checker: React.CSSProperties = {
    backgroundColor: dark ? '#4a4252' : tile,
    backgroundImage:
      'repeating-conic-gradient(' + (dark ? '#544c5d' : '#ebe9ed') + ' 0 25%, transparent 0 50%)',
    backgroundSize: '24px 24px',
  }
  return (
    <View style={{ flexDirection: side ? 'row' : 'column', gap: side ? 14 : compact ? 5 : 10 }}>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={side && { flex: 1 }}>
        <div
          style={{
            position: 'relative',
            height: !mask && error ? 0 : stage,
            overflow: 'hidden',
            touchAction: 'none',
            userSelect: 'none',
            borderRadius: 17,
            cursor: tool === 'Move' ? 'grab' : 'none',
            ...checker,
          }}
          role="application"
          aria-label="Garment cutout"
          aria-description={
            area
              ? 'Arrow keys move the pointer. Hold Shift for fine adjustments. Press Space to erase a small edge area.'
              : 'Arrow keys move the brush. Hold Shift for fine adjustments. Press Space to paint.'
          }
          tabIndex={mask ? 0 : -1}
          onKeyDown={keypress}
          onFocus={() => {
            if (tool !== 'Move') paint(keys.current ?? { x: width / 2, y: stage / 2 }, false)
          }}
          onBlur={() => {
            if (!stroke.current) cursor.current!.style.display = 'none'
          }}
          onPointerDown={begin}
          onPointerMove={drag}
          onPointerUp={finish}
          onLostPointerCapture={finish}
          onPointerCancel={finish}
          onPointerLeave={() => {
            if (!stroke.current) cursor.current!.style.display = 'none'
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div
            style={{
              position: 'absolute',
              top: (stage - h) / 2,
              left: (width - w) / 2,
              width: w,
              height: h,
              visibility: mask && width ? 'visible' : 'hidden',
              pointerEvents: 'none',
              transform: 'translate(' + x + 'px,' + y + 'px)',
            }}
          >
            {mask && tool === 'Restore' && (
              <img
                src={mask.guide}
                alt=""
                draggable={false}
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.3 }}
              />
            )}
            <canvas
              ref={canvas}
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
            />
          </div>
          <span
            ref={cursor}
            style={{
              display: 'none',
              pointerEvents: 'none',
              position: 'absolute',
              top: 0,
              left: 0,
              width: diameter,
              height: diameter,
              borderRadius: '50%',
              boxSizing: 'border-box',
              border: '2px solid white',
              boxShadow: '0 0 0 1px ' + ink + ', inset 0 0 0 1px ' + ink,
            }}
          />
          <canvas
            ref={lens}
            width={176}
            height={176}
            aria-hidden="true"
            style={{
              display: 'none',
              pointerEvents: 'none',
              position: 'absolute',
              top: 9,
              width: 88,
              height: 88,
              borderRadius: 50,
              boxShadow: '0 2px 12px #251c3b40',
              border: '2px solid white',
              ...checker,
            }}
          />
          {!mask && !error && (
            <View style={[center, { height: '100%' }]}>
              <ActivityIndicator color={accent} />
            </View>
          )}
        </div>
      </View>
      {mask && (
        <View
          style={{ width: side ? tools : undefined, gap: compact ? 5 : 10, justifyContent: 'center' }}
        >
          <View style={spread}>
            {(
              [
                ['Undo', Undo2, !status?.undo, () => edit(mask.undo)],
                ['Redo', Redo2, !status?.redo, () => edit(mask.redo)],
                ['Reset edits', RotateCcw, !status?.changed, () => edit(mask.reset)],
                ['Change background', Contrast, false, () => setDark(!dark)],
                ['Zoom out', Minus, zoom <= 1, () => changeZoom(zoom / 2)],
                ['Fit photo', null, false, () => changeZoom(1)],
                ['Zoom in', Plus, zoom >= 8, () => changeZoom(zoom * 2)],
              ] as const
            ).map(([name, I, disabled, on]) => (
              <Tap
                key={name}
                label={name}
                disabled={disabled}
                on={on}
                style={[center, { width: small ? 35 : 44, height: 42, borderRadius: 12 }]}
                hover={{ backgroundColor: tile }}
              >
                {I ? (
                  <I size={19} color={ink} />
                ) : (
                  <T size={14} f="s">
                    {zoom}×
                  </T>
                )}
              </Tap>
            ))}
          </View>
          <View style={[row, { padding: 4, gap: 2, backgroundColor: tile, borderRadius: 15 }]}>
            {(Object.keys(modes) as Tool[]).map((mode) => {
              const I = modes[mode]
              const selected = tool === mode
              const color = selected ? 'white' : ink
              return (
                <Tap
                  key={mode}
                  label={mode}
                  selected={selected}
                  disabled={mode === 'Move' && zoom === 1}
                  on={() => choose(mode)}
                  style={[
                    row,
                    center,
                    {
                      flex: mode === 'Erase area' ? 1.48 : mode === 'Restore' ? 1.2 : 1,
                      minHeight: 40,
                      gap: small ? 4 : 6,
                      borderRadius: 12,
                      backgroundColor: selected ? ink : tile,
                    },
                  ]}
                >
                  {toolbarWidth >= 342 && <I size={16} color={color} />}
                  <T f="s" size={small ? 13 : 14} color={color}>
                    {mode}
                  </T>
                </Tap>
              )
            })}
          </View>
          {area ? (
            <View style={[row, center, { height: 42, gap: 6 }]} accessibilityLiveRegion="polite">
              <T size={small ? 13 : 14} style={{ flexShrink: 1, textAlign: 'center', lineHeight: 18 }}>
                {areaResult === undefined
                  ? 'Tap a small area at the edge to erase it, like part of a hanger.'
                  : areaResult
                    ? 'Area erased. Check the edges or undo.'
                    : 'No small area found.'}
              </T>
              {areaResult === false && (
                <Tap
                  label="Use brush"
                  on={() => choose('Erase')}
                  style={[center, { height: 42, paddingHorizontal: 8 }]}
                >
                  <T f="s" size={14} color={accent}>
                    Use brush
                  </T>
                </Tap>
              )}
            </View>
          ) : tool === 'Move' ? (
            <View style={[center, { height: 42 }]}>
              <T size={14} color={muted}>
                {hint}
              </T>
            </View>
          ) : (
            <View style={[row, { gap: 13 }]}>
              <T f="m" size={14}>
                Brush size
              </T>
              <input
                type="range"
                min={5}
                max={49}
                step={1}
                value={size}
                aria-label="Brush size"
                onChange={(e) => setSize(e.currentTarget.valueAsNumber)}
                style={{
                  accentColor: accent,
                  height: 42,
                  margin: 0,
                  flex: 1,
                  minWidth: 50,
                  cursor: 'pointer',
                }}
              />
              <View style={[center, { width: 46, height: 42 }]}>
                <View style={{ width: size, height: size, borderRadius: 26, backgroundColor: accent }} />
              </View>
            </View>
          )}
          {!compact && (
            <T size={small ? 13 : 14} style={{ textAlign: 'center', lineHeight: 19 }} color={muted}>
              {area
                ? 'Works best on a distinct color.'
                : tool === 'Move'
                  ? 'Tap the zoom level to fit the photo.'
                  : hint}
            </T>
          )}
        </View>
      )}
      <SheetFooter>
        <View style={{ gap: short ? 5 : 10 }}>
          <T
            size={13}
            color={error || empty ? '#923050' : muted}
            style={{ textAlign: 'center', lineHeight: 18 }}
          >
            {error ||
              (empty
                ? 'Restore part of the garment before applying changes.'
                : 'We’ll send the edited cutout to the server to recheck your matches.')}
          </T>
          <View style={[row, { gap: 9 }]}>
            <Action
              secondary
              label="Cancel"
              on={onCancel}
              style={{ flex: 1, height: short ? 44 : 50, paddingHorizontal: 5 }}
            />
            <Action
              label="Apply changes"
              icon={small ? undefined : Check}
              on={apply}
              disabled={!status?.changed || empty}
              style={{ flex: 1.72, height: short ? 44 : 50, paddingHorizontal: 5 }}
            />
          </View>
        </View>
      </SheetFooter>
    </View>
  )
}
