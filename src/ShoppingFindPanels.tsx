import React from 'react'
import { Platform } from 'react-native'
import { Box, Pencil } from 'lucide-react-native'
import type { Session } from './checks'
import { ModelPreview } from './ModelPreview'
import type { Idea } from './purchase'
import { PhotoDetail } from './ShopPhoto'
import { RecordSheet } from './ShoppingLog'
import { ShoppingLook } from './ShoppingLook'
import type { Data, Look } from './stylist'
import type { FindSaving } from './useFindSaving'
import type { ShoppingPanel } from './useShoppingPanel'
import type { WardrobeCheck } from './useWardrobeCheck'
import { Action, Sheet } from './ui'

// Panels about the current find itself: its photo, scan, saved record and looks.

type FindProps = { session: Session; find: WardrobeCheck; panels: ShoppingPanel }

export function FindDetails({ session: { check }, find, panels }: FindProps) {
  const { candidate, scannedFind } = find
  const { setPanel, edit, close } = panels
  return (
    <Sheet title={candidate.name} close={close}>
      <PhotoDetail shot={check} candidate={candidate} />
      {Platform.OS === 'web' && scannedFind && (
        <Action icon={Box} label="View in 3D" on={() => setPanel('find3d')} />
      )}
      {check && <Action label="Edit item details" on={edit} icon={Pencil} secondary />}
    </Sheet>
  )
}

export function FindIn3D({ session, find, panels }: FindProps) {
  const { candidate, companion, closest, demo } = find
  const { panel, setPanel, select, close } = panels
  return (
    <ModelPreview
      item={candidate}
      pending={session.check?.pendingModel}
      companion={
        companion && !demo
          ? {
              piece: companion,
              label: closest ? 'Compare with yours' : 'View together',
              open: () => {
                select(companion)
                setPanel(closest ? 'compare3d' : 'match3d')
              },
            }
          : undefined
      }
      close={panel === 'direct3d' ? close : () => setPanel('store')}
    />
  )
}

type RecordProps = FindProps & { status: 'wish' | 'skipped' | 'bought'; saving: FindSaving }
export function RecordPanel({ session, find, panels, status, saving }: RecordProps) {
  const { candidate, existing, demo, verdict, focus, canKeepLook, changedFind } = find
  const { idea, close } = panels
  const wishIdea = canKeepLook ? idea : undefined
  return (
    <RecordSheet
      pendingModel={session.check?.pendingModel}
      piece={candidate}
      status={status}
      verdict={demo && existing?.status === status ? existing.verdict : verdict}
      focus={focus}
      outfit={status === 'wish' ? wishIdea?.occasion : undefined}
      existing={existing}
      initialUrl={existing ? existing.url : session.url}
      initialPrice={session.priceCents}
      changed={changedFind}
      close={close}
      save={(entry) => {
        if (status === 'bought') return saving.buy(entry)
        saving.recorded({
          ...entry,
          look:
            status === 'wish' && wishIdea
              ? { ids: wishIdea.items.map((p) => p.id), occasion: wishIdea.occasion }
              : existing?.look,
        })
      }}
    />
  )
}

type LookProps = {
  data: Data
  find: WardrobeCheck
  panels: ShoppingPanel
  idea: Idea
  compareWith: (samples: boolean) => void
  pickBasics: () => void
  saveLook: (look: Look) => void
  planLook: (look: Look) => void
}
export function LookPanel({
  data,
  find,
  panels,
  idea,
  compareWith,
  pickBasics,
  saveLook,
  planLook,
}: LookProps) {
  const { result, demo, existing, canKeepLook, own } = find
  const { alternative, usingOwned, view, setPanel, close } = panels
  return (
    <ShoppingLook
      idea={idea}
      initial={alternative}
      check={result}
      useOwned={usingOwned}
      sample={demo}
      saved={data.saved}
      wishlisted={existing?.status === 'wish'}
      canWish={canKeepLook}
      onPersonal={() => {
        if (own.length) compareWith(false)
        else {
          close()
          pickBasics()
        }
      }}
      onWish={(chosen) => {
        view(chosen)
        setPanel('wish')
      }}
      onSave={saveLook}
      onPlan={(look) => {
        close()
        planLook(look)
      }}
      close={close}
    />
  )
}
