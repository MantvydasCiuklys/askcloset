import React, { useEffect, useState } from 'react'
import { ActivityIndicator, Image, View } from 'react-native'
import { Box, ChevronRight, Download, RefreshCw, Video, Trash2 } from 'lucide-react-native'
import { GarmentViewer } from './GarmentViewer'
import { SpinExport } from './SpinExport'
import { downloadModel, loadModel, modelBytes } from './scanService'
import type { Piece } from './stylist'
import { Action, Photo, Sheet, T, Tap, accent, center, muted, row, tile } from './ui'

export function ExportModel({ bytes, name }: { bytes: Uint8Array; name: string }) {
  const [failed, fail] = useState(false)
  return (
    <View style={[row, { flexWrap: 'wrap', justifyContent: 'space-evenly', columnGap: 14 }]}>
      <SpinExport bytes={bytes} name={name} />
      <Tap
        label="Download 3D model"
        style={[row, center, { gap: 7, minHeight: 44 }]}
        on={() => {
          try {
            downloadModel(bytes, name)
            fail(false)
          } catch {
            fail(true)
          }
        }}
      >
        <Download size={17} color={accent} />
        <T f="s" color={accent} size={14}>
          Download .glb
        </T>
      </Tap>
      {failed && (
        <T color="#914029" size={14}>
          Couldn’t start a download. Check browser permissions.
        </T>
      )}
    </View>
  )
}

function useModel(item?: Piece, pending?: string, sample = false) {
  const [bytes, set] = useState<Uint8Array>()
  const [failed, fail] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const request = new AbortController()
    fail(false)
    set(undefined)
    if (pending) {
      try {
        set(modelBytes(pending))
      } catch {
        fail(true)
      }
      return
    }
    if (!sample && !item?.modelId) {
      fail(true)
      return
    }
    loadModel(item?.modelId, request.signal)
      .then((data) => {
        if (!request.signal.aborted) set(data)
      })
      .catch(() => {
        if (!request.signal.aborted) fail(true)
      })
    return () => request.abort()
  }, [item?.modelId, attempt, sample, pending])
  return { bytes, failed, retry: () => retry((value) => value + 1) }
}

type Props =
  | {
      item: Piece
      close: () => void
      pending?: string
      replace?: () => void
      remove?: () => void
      sample?: never
    }
  | { item?: never; pending?: never; close: () => void; replace?: never; remove?: never; sample: true }

type Companion = { piece: Piece; label: string; open: () => void }

export function ModelPreview({
  item,
  close,
  replace,
  remove,
  sample,
  pending,
  companion,
}: Props & { companion?: Companion }) {
  const { bytes, failed, retry } = useModel(item, pending, sample)
  const [film, toggle] = useState(false)
  const [confirm, ask] = useState(false)
  const name = item?.name ?? 'Burgundy cardigan'
  const fallback = (
    <View style={[center, { height: 197, backgroundColor: tile, borderRadius: 18, padding: 12 }]}>
      {item ? (
        <Photo item={item} />
      ) : (
        <Image
          source={{ uri: '/models/cardigan.png' }}
          resizeMode="contain"
          style={{ width: '100%', height: '100%' }}
        />
      )}
    </View>
  )
  if (confirm && remove)
    return (
      <Sheet title="Remove 3D view?" close={() => ask(false)}>
        <T color={muted} style={{ lineHeight: 22 }}>
          Your photo, item and outfits will stay in your wardrobe. You can’t undo this.
        </T>
        <Action label="Remove 3D view" icon={Trash2} on={remove} />
        <Action label="Cancel" secondary on={() => ask(false)} />
      </Sheet>
    )
  return (
    <Sheet title={sample ? '3D example' : '3D view'} close={close} width={590}>
      {sample && (
        <View style={[row, { gap: 7, padding: 4, borderRadius: 16, backgroundColor: tile }]}>
          {[false, true].map((source) => {
            const selected = film === source
            const Icon = source ? Video : Box
            const text = source ? 'Source video' : '3D model'
            return (
              <Tap
                key={text}
                selected={selected}
                label={text}
                on={() => toggle(source)}
                style={[
                  center,
                  row,
                  {
                    flex: 1,
                    borderRadius: 12,
                    backgroundColor: selected ? 'white' : 'transparent',
                    minHeight: 39,
                    gap: 6,
                  },
                ]}
              >
                <Icon color={selected ? accent : muted} size={16} />
                <T f="s" size={14} color={selected ? accent : muted}>
                  {text}
                </T>
              </Tap>
            )
          })}
        </View>
      )}
      {film ? (
        <video
          aria-label="Full turn of a digital cardigan"
          src="/models/cardigan.mp4"
          controls
          autoPlay
          muted
          loop
          playsInline
          style={{
            width: '100%',
            display: 'block',
            maxHeight: 'min(44vh,395px)',
            borderRadius: 18,
            backgroundColor: '#F3F0ED',
          }}
        />
      ) : bytes ? (
        <GarmentViewer bytes={bytes} label={name} fallback={fallback} />
      ) : failed ? (
        <>
          {fallback}
          <T color={muted}>This 3D view couldn’t load. Check your connection.</T>
          <Action label="Try again" icon={RefreshCw} secondary on={retry} />
        </>
      ) : (
        <View style={[center, { height: 260, gap: 12 }]} accessibilityLiveRegion="polite">
          <ActivityIndicator color={accent} />
          <T color={muted}>Loading 3D view…</T>
        </View>
      )}
      <View style={{ gap: 7 }}>
        <T f="s" size={17}>
          {name}
        </T>
        <T color={muted} size={14} style={{ lineHeight: 21 }}>
          {sample
            ? 'Reconstructed from a turntable video of a digital garment. Capture the front, back and both sides of yours in one slow circle.'
            : 'An estimate of the visible shape and surface. Sizing, fit and fabric movement can differ.'}
        </T>
      </View>
      {companion && bytes && (
        <Tap
          label={companion.label + ', ' + companion.piece.name}
          on={companion.open}
          style={[row, { backgroundColor: tile, borderRadius: 16, padding: 12, gap: 12 }]}
        >
          <View style={{ width: 44, height: 48 }}>
            <Photo item={companion.piece} />
          </View>
          <View style={{ gap: 2, flex: 1 }}>
            <T f="s" size={15}>
              {companion.label}
            </T>
            <T lines={1} size={14} color={muted}>
              {companion.piece.name}
            </T>
          </View>
          <ChevronRight size={18} color={accent} />
        </Tap>
      )}
      {sample ? (
        <Action label="Back to 3D scan" on={close} />
      ) : replace ? (
        <Action label="Scan again" icon={Video} secondary on={replace} />
      ) : (
        <Action label="Back to check" on={close} />
      )}
      <View style={[row, { flexWrap: 'wrap', justifyContent: 'space-evenly', gap: 8 }]}>
        {bytes && !film && <ExportModel bytes={bytes} name={name} />}
        {remove && (
          <Tap
            label="Remove 3D view"
            on={() => ask(true)}
            style={[row, center, { gap: 6, minHeight: 44 }]}
          >
            <Trash2 size={16} color={muted} />
            <T size={14} f="m" color={muted}>
              Remove 3D view
            </T>
          </Tap>
        )}
      </View>
    </Sheet>
  )
}

type ScanPairProps = {
  find: Piece
  pending?: string
  owned: Piece
  sample: boolean
  close: () => void
  children?: React.ReactNode
}

export function ScanPair({ find, pending, owned, sample, close, children }: ScanPairProps) {
  const storeScan = !!(pending || find.modelId)
  const dual = storeScan && !!owned.modelId
  const left = useModel(find, pending)
  const right = useModel(owned)
  const [side, choose] = useState<'Both' | 'In store' | 'Yours'>('Both')
  const pair = side === 'Both'
  const useRight = side === 'Yours' || !storeScan
  const main = useRight ? right : left
  const piece = useRight ? owned : find
  const other = useRight ? find : owned
  const problem = main.failed || (dual && pair && right.failed)
  const tabs = dual
    ? (['Both', 'In store', 'Yours'] as const)
    : (['Both', storeScan ? 'In store' : 'Yours'] as const)
  const source = useRight
    ? find.template
      ? 'Reference'
      : 'Store photo'
    : sample
      ? 'Sample'
      : owned.template
        ? 'Your basic'
        : 'Your photo'
  const photos = (
    <View style={[row, center, { backgroundColor: tile, padding: 12, borderRadius: 16 }]}>
      {(pair ? [find, owned] : [piece]).map((p) => (
        <View key={p.id} style={{ flex: 1, height: 172 }}>
          <Photo item={p} />
        </View>
      ))}
    </View>
  )
  return (
    <Sheet title={dual ? 'Compare in 3D' : 'Scan and photo'} close={close} width={760}>
      <View style={[row, { padding: 4, borderRadius: 15, backgroundColor: tile }]}>
        {tabs.map((value) => {
          const text = dual ? value : value === 'Both' ? 'Side by side' : '3D only'
          return (
            <Tap
              key={value}
              label={'Show ' + text.toLowerCase()}
              selected={side === value}
              on={() => choose(value)}
              style={[
                center,
                {
                  flex: 1,
                  minHeight: 40,
                  borderRadius: 12,
                  backgroundColor: value === side ? 'white' : 'transparent',
                },
              ]}
            >
              <T f="s" size={14} color={value === side ? accent : muted}>
                {text}
              </T>
            </Tap>
          )
        })}
      </View>
      {problem ? (
        <>
          {photos}
          <T size={15} color={muted} style={{ lineHeight: 21 }}>
            {!dual
              ? 'The 3D view couldn’t load. You can still compare the photos.'
              : left.failed && right.failed
                ? 'Neither 3D view could load.'
                : left.failed
                  ? 'The store scan couldn’t load. You can still open yours.'
                  : 'Your wardrobe scan couldn’t load. You can still open the store scan.'}
          </T>
          <Action
            label="Try again"
            secondary
            icon={RefreshCw}
            on={() => {
              if (storeScan && left.failed) left.retry()
              if (owned.modelId && right.failed) right.retry()
            }}
          />
        </>
      ) : main.bytes && (!dual || !pair || right.bytes) ? (
        <GarmentViewer
          label={piece.name}
          bytes={main.bytes}
          fallback={photos}
          compare={pair && dual && right.bytes ? { bytes: right.bytes, label: owned.name } : undefined}
          reference={
            pair && !dual
              ? {
                  first: useRight,
                  label: other.name,
                  source,
                  image: <Photo item={other} />,
                }
              : undefined
          }
        />
      ) : (
        <View style={[center, { height: 252, gap: 12 }]} accessibilityLiveRegion="polite">
          <ActivityIndicator color={accent} />
          <T color={muted}>Loading {pair && dual ? 'both scans' : '3D view'}…</T>
        </View>
      )}
      {pair ? (
        <T size={14} color={muted} style={{ lineHeight: 20 }}>
          {dual
            ? 'Each garment is scaled to its own frame. Compare the cut and details. Sizes and fit can differ.'
            : sample
              ? 'Compare with a sample wardrobe piece. Scale and fit can differ.'
              : 'Turn the scan to check the details. Scale and fit can differ.'}
        </T>
      ) : (
        <View style={{ gap: 6 }}>
          <T size={17} f="s">
            {piece.name}
          </T>
          {main.bytes && <ExportModel bytes={main.bytes} name={piece.name} />}
        </View>
      )}
      {children}
      <Action label="Back to comparison" secondary={!!children} on={close} />
    </Sheet>
  )
}
