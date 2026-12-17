import React, { useEffect, useRef, useState } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { ArrowDown, ArrowLeft, Check, Plus, ScanLine, ShieldCheck } from 'lucide-react-native'
import {
  Action,
  SheetFooter,
  T,
  Tap,
  accent,
  center,
  ink,
  line,
  muted,
  row,
  spread,
  tile,
  useSheetDismiss,
  useSheetPage,
} from './ui'
import { stamp } from './videoFrames'
import { photoLimit, type Still } from './videoCloset.web'

type Props = {
  frames: (Still & { included: boolean })[]
  change: () => void
  toggle: (index: number) => void
  pick?: (index?: number) => void
  analyze: () => void
  error: string
}

export function VideoSelection({ frames, change, toggle, pick, analyze, error }: Props) {
  const { width, height } = useWindowDimensions()
  const [preview, open] = useState<number>()
  useSheetPage(preview === undefined ? 'selection' : 'detail-' + preview, preview === undefined)
  const selected = frames.filter((s) => s.included)
  const atLimit = frames.length >= photoLimit
  const landscape = height < 510 && width >= 520
  const columns =
    frames.length === 1
      ? 1
      : frames.length > 6 && width >= 600
        ? 4
        : frames.length > 4 || (frames.length === 3 && width >= 400)
          ? 3
          : 2
  const rows = Math.max(1, Math.ceil(frames.length / columns))
  const stillHeight = Math.min(
    frames.length === 1 ? 280 : frames.length <= 2 ? 210 : 140,
    Math.max(80, (height * 0.91 - (landscape ? 210 : 328)) / rows - 44),
  )
  const compact = width < 365
  const grid = useRef<HTMLDivElement>(null)
  const [seen, mark] = useState<Set<number>>(() => new Set())
  // Check that a photo actually entered the scroll viewport before offering
  // to send it. Scrolling normally counts, so most people need no extra tap.
  useEffect(() => {
    const container = grid.current
    if (!container || typeof IntersectionObserver === 'undefined') return
    const visibility = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter(
          (entry) => entry.isIntersecting && entry.intersectionRatio >= 0.75,
        )
        if (!visible.length) return
        mark((known) => {
          const next = new Set(known)
          for (const entry of visible) next.add(Number(entry.target.getAttribute('data-time')))
          return next.size === known.size ? known : next
        })
      },
      { threshold: 0.75 },
    )
    // SheetFooter mounts into its own slot and resizes the scroller on mount.
    const id = requestAnimationFrame(() => {
      for (const element of Array.from(container.querySelectorAll('img[data-time]')))
        visibility.observe(element)
    })
    return () => {
      cancelAnimationFrame(id)
      visibility.disconnect()
    }
  }, [frames, preview])
  const more = selected.filter((s) => !seen.has(s.time))
  function closePreview() {
    if (preview === undefined) return
    mark((known) => new Set(known).add(frames[preview].time))
    open(undefined)
  }
  useSheetDismiss(preview === undefined ? undefined : closePreview)
  function inspect(index: number) {
    if (pick) return pick(index)
    open(index)
  }
  function reveal() {
    // Without visibility events, show each unseen photo before enabling Check.
    if (typeof IntersectionObserver === 'undefined') return open(frames.indexOf(more[0]))
    const photo = grid.current?.querySelector('img[data-time="' + more[0].time + '"]')
    photo?.scrollIntoView({ block: 'center', inline: 'nearest' })
    if (!photo) return
    // Even a full row may not fit in landscape or with large type. In that
    // case use the full photo view, which preserves the review progress.
    let limit = window.innerHeight
    for (let root = photo.parentElement; root; root = root.parentElement) {
      if (getComputedStyle(root).overflowY !== 'visible') limit = Math.min(limit, root.clientHeight)
    }
    if (photo.getBoundingClientRect().height * 0.75 + 1 > limit) open(frames.indexOf(more[0]))
  }
  if (preview !== undefined) {
    const photo = frames[preview]
    return (
      <>
        <View style={[spread, { gap: 8 }]}>
          <Tap label="Back to selection" on={closePreview} style={[row, { gap: 6, minHeight: 44 }]}>
            <ArrowLeft size={17} color={accent} />
            <T color={accent} f="s" size={14}>
              Back to selection
            </T>
          </Tap>
          <T color={muted} size={14}>
            {preview + 1} / {frames.length}
          </T>
        </View>
        <img
          src={photo.original}
          alt={pick ? 'Video frame at ' + stamp(photo.time) : 'Live scan photo ' + (preview + 1)}
          style={{
            objectFit: 'contain',
            width: '100%',
            height: Math.max(112, Math.min(520, height * 0.91 - 250)),
            backgroundColor: tile,
            borderRadius: 14,
          }}
        />
        <SheetFooter>
          <Action
            secondary={photo.included}
            label={photo.included ? 'Skip this photo' : 'Include this photo'}
            on={() => {
              toggle(preview)
              closePreview()
            }}
          />
        </SheetFooter>
      </>
    )
  }
  return (
    <>
      <View style={{ gap: landscape ? 6 : 12 }}>
        <View style={spread}>
          <Tap
            label={pick ? 'Change video' : 'Start over'}
            on={change}
            style={[row, { gap: 5, minHeight: 44 }]}
          >
            <ArrowLeft size={16} color={accent} />
            <T f="s" color={accent} size={14}>
              {pick ? 'Change video' : 'Start over'}
            </T>
          </Tap>
          {landscape && !!frames.length && (
            <T size={14} color={muted} style={{ textAlign: 'center', flexShrink: 1 }}>
              {pick && atLimit ? 'Tap to skip · Change to replace' : 'Tap to include or skip'}
            </T>
          )}
          <T f="m" color={accent} size={14}>
            {selected.length} selected
          </T>
        </View>
        {(!landscape || !frames.length) && (
          <View style={{ gap: 5 }}>
            <T f="s" size={19}>
              {frames.length ? 'Choose photos to check' : 'Choose a clearer moment'}
            </T>
            <T color={muted} size={14} style={{ lineHeight: 20 }}>
              {!frames.length
                ? 'Pause the video on a clear view of one garment.'
                : pick && atLimit
                  ? 'Tap to include or skip. Use Change to replace a photo.'
                  : 'Keep one clear photo per piece. Tap to include or skip.'}
            </T>
          </View>
        )}
        <div ref={grid} style={{ display: 'flex', flexWrap: 'wrap', rowGap: 6, marginInline: -4 }}>
          {frames.map((s, i) => (
            <View
              key={s.time}
              style={{
                paddingHorizontal: 4,
                width:
                  columns === 4 ? '25%' : columns === 3 ? '33.333%' : columns === 2 ? '50%' : '100%',
              }}
            >
              <Tap
                selected={s.included}
                label={(s.included ? 'Skip' : 'Include') + ' photo ' + (i + 1)}
                on={() => toggle(i)}
                hover={{ borderColor: s.included ? ink : accent }}
                style={{
                  borderWidth: 1.5,
                  borderColor: s.included ? accent : line,
                  borderRadius: 14,
                  overflow: 'hidden',
                  height: stillHeight,
                  backgroundColor: tile,
                }}
              >
                <img
                  src={s.original}
                  alt={pick ? `Photo ${i + 1} at ${stamp(s.time)}` : 'Live scan photo ' + (i + 1)}
                  data-time={s.time}
                  style={{
                    objectFit: 'contain',
                    height: '100%',
                    width: '100%',
                    opacity: s.included ? 1 : 0.55,
                  }}
                />
                <View
                  style={[
                    center,
                    {
                      position: 'absolute',
                      top: 6,
                      right: 6,
                      minWidth: 24,
                      height: 24,
                      paddingHorizontal: s.included ? 0 : 7,
                      backgroundColor: s.included ? accent : 'white',
                      borderWidth: 1,
                      borderColor: s.included ? 'white' : line,
                      borderRadius: 12,
                    },
                  ]}
                >
                  {s.included ? (
                    <Check size={15} color="white" />
                  ) : (
                    <T f="m" size={12} color={muted}>
                      Skipped
                    </T>
                  )}
                </View>
              </Tap>
              <Tap
                label={(pick ? 'Change photo ' : 'View photo ') + (i + 1)}
                on={() => inspect(i)}
                style={[
                  center,
                  row,
                  { gap: 6, minHeight: 44, flexWrap: 'wrap', alignContent: 'center' },
                ]}
              >
                {pick && !compact && (
                  <T color={muted} size={12}>
                    {stamp(s.time)}
                  </T>
                )}
                <T color={accent} f="s" size={13}>
                  {pick ? 'Change' : 'View'}
                </T>
              </Tap>
            </View>
          ))}
        </div>
        {pick && !atLimit && (
          <Action
            secondary
            label={frames.length ? 'Add another moment' : 'Pick a moment'}
            icon={Plus}
            on={() => pick()}
          />
        )}
      </View>
      <SheetFooter>
        <View style={{ gap: 11 }}>
          {error ? (
            <View accessibilityRole="alert">
              <T size={14} color="#904530">
                {error}
              </T>
            </View>
          ) : (
            <View style={[row, { gap: 6, alignItems: 'flex-start' }]}>
              <ShieldCheck color={muted} size={17} />
              <T color={muted} size={13} style={{ flex: 1, lineHeight: 18 }}>
                Only selected photos are sent. Check for faces and personal details.
              </T>
            </View>
          )}
          {more.length ? (
            <Action label={'Review ' + more.length + ' more'} icon={ArrowDown} on={reveal} />
          ) : (
            <Action
              icon={ScanLine}
              label={
                selected.length
                  ? 'Check ' + selected.length + (selected.length === 1 ? ' photo' : ' photos')
                  : 'Select a photo'
              }
              on={analyze}
              disabled={!selected.length}
            />
          )}
        </View>
      </SheetFooter>
    </>
  )
}
