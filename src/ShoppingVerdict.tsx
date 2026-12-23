import React, { type ReactNode } from 'react'
import { View } from 'react-native'
import type { BasicChoice } from './basics'
import { checkPrice, type Session } from './checks'
import { Comparison } from './Comparison'
import { DecisionActions, FindActions } from './FindActions'
import { FirstCheck } from './FirstCheck'
import type { budgetNote } from './journal'
import type { Focus } from './purchase'
import type { ShoppingLayout } from './shoppingLayout'
import { ShoppingMatches } from './ShoppingMatches'
import { CompareWishlist, ShoppingNextSteps, type SuggestedPick } from './ShoppingNextSteps'
import type { Category, Piece, Style } from './stylist'
import type { FindSaving } from './useFindSaving'
import type { ShoppingPanel } from './useShoppingPanel'
import type { WardrobeCheck } from './useWardrobeCheck'
import { T, Tap, accent, spread } from './ui'

export type VerdictProps = {
  layout: ShoppingLayout
  find: WardrobeCheck
  panels: ShoppingPanel
  saving: FindSaving
  session: Session
  setSession: React.Dispatch<React.SetStateAction<Session>>
  guest: boolean
  preference: Style
  budget?: ReturnType<typeof budgetNote>
  source: ReactNode
  header: ReactNode
  quickSave: ReactNode
  suggestedPick?: SuggestedPick
  compareWith: (samples: boolean) => void
  addClothes: () => void
  pickBasics: (category?: Category, choices?: BasicChoice[]) => void
  addBasics: (items: Piece[]) => void
  openJournal: () => void
}

// The advice for an identified find: the comparison, what to do next and the
// closest pieces in the wardrobe.
export function ShoppingVerdict({
  layout,
  find,
  panels,
  saving,
  session,
  setSession,
  guest,
  preference,
  source,
  header,
  quickSave,
  suggestedPick,
  compareWith,
  addClothes,
  pickBasics,
  addBasics,
  openJournal,
  metrics,
  recentChecks,
  budget,
}: VerdictProps & { metrics: ReactNode; recentChecks: ReactNode }) {
  const { w, stack, quickStart, sideBar, resultView, wideResult, shortResult } = layout
  const { check } = session
  const { candidate, existing, changedFind, count, demo, firstCheck, result, focus, decision } = find
  const { current, page, replacement, comparePieces, closeMatch, reference, canCompare } = find
  const { otherWishes, recordedLook, canKeepLook } = find
  const { similar, pairs, ideas, coverage } = result
  const { setPanel, detail, showLook, otherPieces } = panels
  const moreActions = (
    <FindActions
      secondaryOnly={resultView}
      status={existing?.status}
      changed={changedFind}
      wish={() => setPanel('wish')}
      skip={saving.skip}
      journal={openJournal}
      budget={budget}
      paid={
        check && {
          price: checkPrice(session, existing),
          wears: session.estimatedWears,
          estimate: () => setPanel('value'),
          buy: saving.confirmPurchase,
        }
      }
    />
  )
  function choose(value: Focus) {
    const { alternative } = result.decision(value)
    const nextPage =
      alternative && current && !result.canSwap(current, alternative)
        ? ideas.findIndex((idea) => result.canSwap(idea, alternative))
        : page
    setSession({ ...session, focus: value, page: Math.max(0, nextPage) })
  }
  return (
    <>
      {check && !quickStart && !count && (
        <View style={[spread, { marginBottom: 10, gap: 6, flexWrap: 'wrap' }]}>
          {otherPieces && (
            <Tap
              label="Other pieces"
              hint="Pick another piece from this photo"
              on={otherPieces}
              style={{ paddingVertical: 6 }}
            >
              <T color={accent} f="s" size={14}>
                Other pieces
              </T>
            </Tap>
          )}
          {!otherPieces && quickSave}
          {stack && source}
        </View>
      )}
      {firstCheck ? (
        <FirstCheck
          key={candidate.id + '-' + candidate.category}
          candidate={candidate}
          style={preference}
          more={(choices) => pickBasics(undefined, choices)}
          save={addBasics}
        />
      ) : (
        <Comparison
          actions={
            resultView && (
              <View style={{ gap: 12 }}>
                <DecisionActions
                  status={existing?.status}
                  changed={changedFind}
                  wish={() => setPanel('wish')}
                  save={saving.bookmark}
                  skip={saving.skip}
                />
                {wideResult && moreActions}
                {wideResult && !!otherWishes.length && (
                  <CompareWishlist on={() => setPanel('wishlistCompare')} />
                )}
              </View>
            )
          }
          stats={!wideResult && metrics}
          breakdown={() => setPanel('breakdown')}
          candidate={candidate}
          decision={decision}
          focus={focus}
          choose={choose}
          ideas={ideas}
          page={page}
          setPage={(page) => setSession({ ...session, page })}
          alternative={replacement}
          sample={demo}
          inspectSimilar={(p) => detail(p, 'compare')}
          show={showLook}
          inspect={() => setPanel('store')}
          add={addClothes}
          pick={suggestedPick}
          similar={comparePieces}
          closest={similar[0]?.piece}
          pair={pairs[0]?.piece}
          inspectPair={(p) => detail(p, 'match')}
          complete={!!coverage.rows[page]?.complete}
        />
      )}
      {(!wideResult ||
        (!!closeMatch && !!reference && !comparePieces) ||
        (recordedLook && canKeepLook) ||
        demo ||
        (suggestedPick && (!!current || !!comparePieces || !!pairs.length))) && (
        <ShoppingNextSteps
          layout={layout}
          find={find}
          guest={guest}
          suggestedPick={suggestedPick}
          moreActions={moreActions}
          compare={(p) => detail(p, 'compare')}
          compareWishlist={() => setPanel('wishlistCompare')}
          showLook={showLook}
          compareWith={compareWith}
          addClothes={addClothes}
        />
      )}
      {resultView && recentChecks}
      {shortResult && <View style={{ marginTop: 16 }}>{header}</View>}
      {!!count && (
        <ShoppingMatches
          similar={similar}
          pairs={pairs}
          canCompare={canCompare}
          category={candidate.category}
          demo={demo}
          detail={detail}
          open={setPanel}
        />
      )}
    </>
  )
}
