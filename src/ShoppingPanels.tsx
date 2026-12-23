import React from 'react'
import type { BasicChoice } from './basics'
import {
  asEntry,
  changePrice,
  checkPrice,
  openCheck,
  switchCheck,
  type Check,
  type Session,
} from './checks'
import { FindValue } from './FindValue'
import { GarmentScan } from './GarmentScan'
import type { Capture } from './capture'
import { budgetNote, type ShoppingEntry } from './journal'
import { OutfitBreakdown } from './OutfitBreakdown'
import { requirePhotoAccount } from './service'
import { DescribePanel, DetailsPanel, GarmentPanel, LinkPanel } from './ShoppingCheckPanels'
import { FindDetails, FindIn3D, LookPanel, RecordPanel } from './ShoppingFindPanels'
import { MatchList } from './ShoppingMatches'
import type { SuggestedPick } from './ShoppingNextSteps'
import { RepeatPurchase } from './ShoppingPair'
import { PairIn3D, SideBySide, WornTogether, swapFor } from './ShoppingPairPanels'
import { ClearChecks, ComparisonScope, ShoppingGuide } from './ShoppingSheets'
import { localDate, type Category, type Data, type Look, type Piece } from './stylist'
import type { FindSaving } from './useFindSaving'
import type { ShoppingPanel } from './useShoppingPanel'
import type { WardrobeCheck } from './useWardrobeCheck'
import { WishlistComparison } from './WishlistComparison'
import { Sheet } from './ui'
import { pieceWorn } from './wear'

type Props = {
  data: Data
  session: Session
  setSession: React.Dispatch<React.SetStateAction<Session>>
  guest: boolean
  obscured: boolean
  find: WardrobeCheck
  panels: ShoppingPanel
  saving: FindSaving
  recent: Check[]
  suggestedPick?: SuggestedPick
  pick: (camera: boolean, url?: string) => void
  again: (photo: Capture, url?: string) => void
  change: (next: Session) => void
  openAtTop: (next: Session) => void
  compareWith: (samples: boolean) => void
  example: (n: number) => void
  addClothes: () => void
  pickBasics: (category?: Category, choices?: BasicChoice[]) => void
  inspect: (piece: Piece) => void
  openWish: (entry: ShoppingEntry) => void
  openJournal: () => void
  saveLook: (look: Look) => void
  planLook: (look: Look) => void
}

// Every dialog of the shopping screen, in one place. At most one is open, apart
// from a shared product link, which opens its own sheet.
export function ShoppingPanels(props: Props) {
  const { data, session, setSession, guest, obscured, find, panels, saving, recent, pick, again } = props
  const { suggestedPick, change, openAtTop, compareWith, example, addClothes, pickBasics } = props
  const { inspect, openWish, openJournal, saveLook, planLook } = props
  const { check } = session
  const { candidate, existing, own, demo, result, decision, focus, closest, otherWishes } = find
  const { similar, pairs, coverage } = result
  const { panel, setPanel, draft, active, idea, close, detail, showLook } = panels
  const basics = () => pickBasics()
  const selected =
    (panel === 'match' || panel === 'match3d') && active ? result.withMatch(active) : undefined
  const comparison = active && similar.find((s) => s.piece.id === active.id)
  const pairing = active && pairs.find((s) => s.piece.id === active.id)
  const swappable =
    active && (panel === 'compare' || panel === 'compare3d') ? swapFor(find, active) : undefined
  return (
    <>
      {panel === 'scanFind' && (
        <GarmentScan
          shopping
          usePhoto={() => pick(false)}
          owned={own}
          signIn={guest ? requirePhotoAccount : undefined}
          close={close}
          back={close}
          save={(piece, pendingModel) =>
            openAtTop(
              openCheck(session, { check: { piece, pendingModel, original: piece.photo ?? '' } }),
            )
          }
        />
      )}
      {(panel === 'find3d' || panel === 'direct3d') && (
        <FindIn3D session={session} find={find} panels={panels} />
      )}
      {(panel === 'match3d' || panel === 'compare3d') && active && (
        <PairIn3D
          find={find}
          active={active}
          pending={check?.pendingModel}
          swappable={swappable}
          selected={selected}
          showLook={showLook}
          close={() => setPanel(panel === 'match3d' ? 'match' : 'compare')}
        />
      )}
      {panel === 'help' && (
        <ShoppingGuide
          close={close}
          tryExample={find.start ? () => example(0) : undefined}
          pickBasics={basics}
        />
      )}
      {(panel === 'describe' || panel === 'describeEdit') && (
        <DescribePanel
          panels={panels}
          session={session}
          existing={existing}
          openAtTop={openAtTop}
          guest={guest}
          usePhoto={() => (guest ? requirePhotoAccount() : pick(false, panels.draftUrl))}
        />
      )}
      {(panel === 'link' || session.shared !== undefined) && (
        <LinkPanel
          data={data}
          panels={panels}
          session={session}
          guest={guest}
          recent={recent}
          openAtTop={openAtTop}
          pick={pick}
          inspect={inspect}
          openWish={openWish}
          openJournal={openJournal}
        />
      )}
      {panel === 'repeat' && check && active && (
        <RepeatPurchase
          candidate={candidate}
          owned={active}
          worn={pieceWorn(data, active.id, localDate())}
          close={close}
          inspect={inspect}
          buy={() => setPanel('bought')}
        />
      )}
      {panel === 'value' && check && (
        <FindValue
          piece={candidate}
          price={checkPrice(session, existing)}
          wears={session.estimatedWears}
          similar={demo ? undefined : closest?.piece}
          history={data.worn}
          budget={(price) => budgetNote(data, candidate.id, price, new Date())}
          close={close}
          apply={(price, estimatedWears) =>
            change({ ...changePrice(session, candidate.id, price), estimatedWears })
          }
        />
      )}
      {(panel === 'wish' || panel === 'skipped' || panel === 'bought') && (
        <RecordPanel session={session} find={find} panels={panels} status={panel} saving={saving} />
      )}
      {panel === 'clear' && (
        <ClearChecks clear={() => openAtTop({ index: session.index })} close={close} />
      )}
      {panel === 'selectGarment' && draft?.outfit && (
        <GarmentPanel
          data={data}
          panels={panels}
          session={session}
          recent={recent}
          draft={draft}
          outfit={draft.outfit}
          change={change}
        />
      )}
      {panel === 'store' && <FindDetails session={session} find={find} panels={panels} />}
      {panel === 'scope' && (
        <ComparisonScope
          find={find}
          choose={(samples) => setSession({ ...session, samples, page: undefined })}
          addClothes={addClothes}
          close={close}
        />
      )}
      {(panel === 'edit' || panel === 'crop') && draft && (
        <DetailsPanel
          panels={panels}
          session={session}
          draft={draft}
          change={change}
          retry={() => again(draft, panels.draftUrl)}
        />
      )}
      {(panel === 'pairs' || panel === 'similar') && (
        <Sheet title={panel === 'pairs' ? 'Pairs well with' : 'Similar pieces'} close={close}>
          <MatchList
            list={panel === 'similar' ? similar : pairs}
            noted={panel === 'similar'}
            onSelect={(p) => detail(p, panel === 'pairs' ? 'match' : 'compare')}
          />
        </Sheet>
      )}
      {panel === 'compare' && active && comparison && (
        <SideBySide
          find={find}
          active={active}
          comparison={comparison}
          swappable={swappable}
          worn={pieceWorn(data, active.id, localDate())}
          showLook={showLook}
          open3d={() => setPanel('compare3d')}
          close={close}
        />
      )}
      {panel === 'match' && active && pairing && (
        <WornTogether
          find={find}
          active={active}
          pairing={pairing}
          selected={selected}
          showLook={showLook}
          open3d={() => setPanel('match3d')}
          close={close}
        />
      )}
      {panel === 'recentCompare' && recent.length > 1 && (
        <WishlistComparison
          data={data}
          {...(check
            ? { current: asEntry({ ...session, check }, data.shopping ?? []) }
            : {
                onCheck: (entry: ShoppingEntry) => openAtTop(switchCheck(session, entry.piece.id)),
              })}
          entries={(session.others ?? []).map((o) => asEntry(o, data.shopping ?? []))}
          hidden={obscured}
          basics={basics}
          onPrice={(id, cents) => setSession(changePrice(session, id, cents))}
          close={close}
        />
      )}
      {panel === 'wishlistCompare' && !!otherWishes.length && (
        <WishlistComparison
          data={data}
          current={{
            status: 'wish',
            date: 0,
            ...existing,
            priceCents: checkPrice(session, existing),
            piece: candidate,
            focus,
          }}
          entries={otherWishes}
          hidden={obscured}
          basics={basics}
          close={close}
        />
      )}
      {panel === 'breakdown' && (
        <OutfitBreakdown
          coverage={coverage}
          decision={decision}
          demo={demo}
          comparisonCount={find.comparisonCount}
          similarCount={similar.length}
          closest={similar[0]?.piece}
          compare={(piece) => panels.detail(piece, 'compare')}
          pick={suggestedPick}
          show={showLook}
          close={close}
        />
      )}
      {panel === 'idea' && idea && (
        <LookPanel
          data={data}
          find={find}
          panels={panels}
          idea={idea}
          compareWith={compareWith}
          pickBasics={basics}
          saveLook={saveLook}
          planLook={planLook}
        />
      )}
    </>
  )
}
