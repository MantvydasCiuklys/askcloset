import { useMemo } from 'react'
import { hasFindChanges, type Session } from './checks'
import { findAdvice } from './findAdvice'
import { checkPurchase, examples } from './purchase'
import { isPersonal, type Data } from './stylist'

export type WardrobeCheck = ReturnType<typeof useWardrobeCheck>

// Everything the shopping screen derives from the find and the wardrobe it is
// compared with. No view state lives here.
export function useWardrobeCheck(data: Data, session: Session) {
  const { check, index, focus = 'color' } = session
  const start = !check && !session.example
  const candidate = check?.piece ?? examples[index]
  const scannedFind = !!(check?.pendingModel || candidate.modelId)
  const existing = data.shopping?.find((e) => e.piece.id === candidate.id)
  const otherWishes =
    data.shopping?.filter((e) => e.status === 'wish' && e.piece.id !== candidate.id) ?? []
  const own = data.items.filter(isPersonal)
  const samples = data.items.filter((p) => !isPersonal(p))
  // Never silently compare a real find with the demo user's clothes.
  const demo = !!samples.length && (session.samples ?? (!check && !own.length))
  const wardrobe = demo ? samples : own
  const result = useMemo(
    () => checkPurchase(candidate, data, start ? [] : data.items.filter((p) => isPersonal(p) !== demo)),
    [candidate, data, demo, start],
  )
  const { similar, pairs, ideas, coverage } = result
  const recordedLook = existing?.look
  const savedIdea = recordedLook && result.restore(recordedLook)
  const waitingOnLaundry = !savedIdea && !!recordedLook && !!result.restore(recordedLook, 'save')
  const suggested = check?.piece.tagSuggestion
  // A real purchase may only create a saved outfit with personal clothes.
  const canKeepLook = check ? !demo : demo
  const visualMatch = similar.find((s) => s.visual >= 0.98)
  const closeMatch = visualMatch?.piece
  // Only ask about color or details when it can change the advice or swap.
  const advice = useMemo(() => {
    const answer = result.decision(focus)
    if (!answer.alternative || demo) return answer
    const varies = answer.options.some(({ id }) => {
      if (focus === id) return false
      const next = result.decision(id)
      return (
        answer.alternative?.id !== next.alternative?.id ||
        answer.verdict !== next.verdict ||
        answer.headline !== next.headline ||
        answer.explanation !== next.explanation
      )
    })
    return varies ? answer : { ...answer, options: [] }
  }, [result, focus, demo])
  const decision = findAdvice(
    candidate,
    wardrobe,
    demo,
    coverage,
    advice,
    focus,
    pairs[0]?.piece,
    visualMatch ?? similar[0],
  )
  // Keep the photo, the verdict and the outfit tied to one garment. A visual
  // match can still be useful to compare when it can't replace the new piece.
  const reference = decision.alternative ?? closeMatch
  const swaps = coverage.rows.map((row) => row.alternatives.find((p) => p.id === reference?.id))
  const firstSwap = swaps.findIndex((piece, i) => !!piece && coverage.rows[i].complete)
  const preferred = savedIdea && ideas.findIndex((i) => i.occasion === savedIdea.occasion)
  const initial = preferred !== undefined && preferred >= 0 ? preferred : Math.max(0, firstSwap)
  const page = (session.page ?? initial) % Math.max(1, ideas.length)
  const current = ideas[page]
  const replacement = swaps[page]
  const comparePieces = !current
    ? (reference ?? similar[0]?.piece)
    : closeMatch && firstSwap < 0
      ? reference
      : undefined
  const count = wardrobe.length
  const comparisonCount = wardrobe.filter((p) => p.category === candidate.category).length
  const canCompare = !!similar.length || !!comparisonCount
  const closest = similar.find(({ piece }) => piece.id === reference?.id) ?? similar[0]
  const companion = closest?.piece ?? pairs[0]?.piece
  const verdict = demo || !count ? undefined : decision.verdict
  const changedFind = hasFindChanges(session, existing)
  const savedFind = existing?.status === 'wish' && !changedFind
  const firstCheck = !count && !demo
  return {
    start,
    candidate,
    scannedFind,
    focus,
    existing,
    otherWishes,
    own,
    samples,
    demo,
    result,
    recordedLook,
    savedIdea,
    waitingOnLaundry,
    suggested,
    canKeepLook,
    closeMatch,
    decision,
    reference,
    page,
    current,
    replacement,
    comparePieces,
    count,
    comparisonCount,
    canCompare,
    closest,
    companion,
    verdict,
    changedFind,
    savedFind,
    firstCheck,
  }
}
