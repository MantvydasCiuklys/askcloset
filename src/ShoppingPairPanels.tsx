import React from 'react'
import { Platform } from 'react-native'
import { Box, Sparkles } from 'lucide-react-native'
import { describeSwap } from './findAdvice'
import type { Match } from './matchLabels'
import { ScanPair } from './ModelPreview'
import type { Coverage, Idea } from './purchase'
import { PhotoPair } from './ShoppingPair'
import type { Piece } from './stylist'
import type { WardrobeCheck } from './useWardrobeCheck'
import { Action, Sheet, T, muted } from './ui'

type Swap = Coverage['rows'][number]
type ShowLook = (look: Idea, replace?: Piece) => void

type PairProps = {
  find: WardrobeCheck
  // The wardrobe piece shown beside the find.
  active: Piece
  showLook: ShowLook
  close: () => void
}

// The first outfit where the wardrobe piece can stand in for the find,
// preferring the one on screen and then any complete look.
export function swapFor(find: WardrobeCheck, active: Piece): Swap | undefined {
  const { result, current } = find
  const compatibleRows = result.coverage.rows.filter((row) => result.canSwap(row.idea, active))
  return (
    compatibleRows.find((row) => row.complete && row.idea === current) ??
    compatibleRows.find((row) => row.complete) ??
    compatibleRows[0]
  )
}

function CompareOutfit({ swap, active, showLook }: { swap: Swap; active: Piece; showLook: ShowLook }) {
  return (
    <Action
      label={swap.complete ? 'Compare in an outfit' : 'Compare pairings'}
      icon={Sparkles}
      on={() => showLook(swap.idea, active)}
    />
  )
}

function SeeOutfit({ look, find, showLook }: { look: Idea; find: WardrobeCheck; showLook: ShowLook }) {
  return (
    <Action label="See outfit" icon={Sparkles} on={() => showLook(look, find.decision.alternative)} />
  )
}

function OpenIn3D({ find, active, open }: { find: WardrobeCheck; active: Piece; open: () => void }) {
  return (
    <Action
      label={
        find.scannedFind ? (active.modelId ? 'Compare in 3D' : 'See find in 3D') : 'See yours in 3D'
      }
      icon={Box}
      secondary
      on={open}
    />
  )
}

type Pair3DProps = PairProps & { pending?: string; swappable?: Swap; selected?: Idea }
export function PairIn3D({ find, active, pending, swappable, selected, showLook, close }: Pair3DProps) {
  return (
    <ScanPair find={find.candidate} pending={pending} owned={active} sample={find.demo} close={close}>
      {swappable ? (
        <CompareOutfit swap={swappable} active={active} showLook={showLook} />
      ) : selected ? (
        <SeeOutfit look={selected} find={find} showLook={showLook} />
      ) : null}
    </ScanPair>
  )
}

type SideBySideProps = PairProps & {
  comparison: Match
  swappable?: Swap
  worn?: string
  open3d: () => void
}
export function SideBySide({
  find,
  active,
  comparison,
  swappable,
  worn,
  showLook,
  open3d,
  close,
}: SideBySideProps) {
  const { candidate, demo, scannedFind, result } = find
  return (
    <Sheet title="Side by side" close={close}>
      <PhotoPair a={candidate} b={active} sample={demo} worn={worn} />
      <T color={muted} style={{ lineHeight: 22 }}>
        {active.laundry
          ? comparison.reason + '. This piece is currently in the laundry.'
          : swappable
            ? swappable.complete
              ? describeSwap(candidate, active, demo)
              : 'Try both with the same pieces. Add shoes to complete the look.'
            : comparison.reason +
              (result.coverage.complete
                ? '. We didn’t find an easy swap in these outfits.'
                : '. Compare the cut and fabric before deciding.')}
      </T>
      {Platform.OS === 'web' && (active.modelId || scannedFind) && (
        <OpenIn3D find={find} active={active} open={open3d} />
      )}
      {swappable && <CompareOutfit swap={swappable} active={active} showLook={showLook} />}
    </Sheet>
  )
}

type WornTogetherProps = PairProps & { pairing: Match; selected?: Idea; open3d: () => void }
export function WornTogether({
  find,
  active,
  pairing,
  selected,
  showLook,
  open3d,
  close,
}: WornTogetherProps) {
  return (
    <Sheet title="Wear them together" close={close}>
      <PhotoPair a={find.candidate} b={active} sample={find.demo} />
      <T color={muted}>{pairing.reason}</T>
      {Platform.OS === 'web' && (find.scannedFind || !!active.modelId) && (
        <OpenIn3D find={find} active={active} open={open3d} />
      )}
      {selected && <SeeOutfit look={selected} find={find} showLook={showLook} />}
    </Sheet>
  )
}
