import { useState } from 'react'
import { checkPrice, type Session } from './checks'
import type { ShoppingEntry } from './journal'
import { checkPurchase } from './purchase'
import { purchaseMatch } from './purchaseMatch'
import { saveScan } from './scanService'
import { saveProblem } from './service'
import type { Data, Piece } from './stylist'
import type { ShoppingPanel } from './useShoppingPanel'
import type { WardrobeCheck } from './useWardrobeCheck'

type Options = {
  data: Data
  session: Session
  find: WardrobeCheck
  panels: ShoppingPanel
  checking: boolean
  change: (next: Session) => void
  discard: () => void
  warn: (message: string) => void
  backToTop: () => void
  record: (entry: ShoppingEntry) => void
  onBuy: (p: Piece, purchase: ShoppingEntry) => void
}

export type FindSaving = ReturnType<typeof useFindSaving>

// Moves the current find to the wishlist or the wardrobe. The check stays in
// place until its scan has been stored.
export function useFindSaving({
  data,
  session,
  find,
  panels,
  checking,
  change,
  discard,
  warn,
  backToTop,
  record,
  onBuy,
}: Options) {
  const { check } = session
  const { candidate, existing, own, demo, result, recordedLook, focus, verdict } = find
  const { setPanel, select } = panels
  const [buying, setBuying] = useState(false)
  const [bookmarking, setBookmarking] = useState(false)
  const loading = checking || buying || bookmarking
  function recorded(entry: ShoppingEntry) {
    record(entry)
    change({
      ...session,
      check: check ? { piece: entry.piece, original: entry.piece.photo ?? '' } : undefined,
      url: entry.url,
      priceCents: undefined,
    })
  }
  const bookmark = () => decide('wish')
  // Without a price, the sheet asks for one. It counts toward the skipped total.
  const skip = () =>
    check && checkPrice(session) === undefined ? setPanel('skipped') : decide('skipped')
  async function decide(status: 'wish' | 'skipped') {
    if (loading) return
    if (!check || existing) return setPanel(status)
    try {
      setBookmarking(true)
      const piece = await saveScan(check.piece, check.pendingModel)
      recorded({
        piece,
        priceCents: checkPrice(session),
        status,
        date: Date.now(),
        url: session.url,
        verdict,
        focus,
      })
    } catch (error) {
      warn(saveProblem(error, 'Couldn’t save your find. Your check is still here.'))
      backToTop()
    } finally {
      setBookmarking(false)
    }
  }
  function confirmPurchase() {
    const owned = purchaseMatch(candidate, own)
    if (!owned) return void buy()
    select(owned)
    setPanel('repeat')
  }
  async function buy() {
    const photo = check?.piece.photo
    if (!check || (!photo && !check.piece.template)) return
    try {
      setBuying(true)
      const piece = await saveScan(check.piece, check.pendingModel)
      // Browsing sample looks must never erase the shopper's saved outfit or
      // turn a sample recommendation into their purchase history.
      const personal = demo ? checkPurchase(candidate, data, own) : result
      const purchaseVerdict = own.length ? personal.decision(focus).verdict : undefined
      discard()
      onBuy(piece, {
        ...existing,
        priceCents: checkPrice(session, existing),
        piece,
        status: 'bought',
        date: Date.now(),
        url: existing ? existing.url : session.url,
        verdict: purchaseVerdict,
        helpful: existing?.verdict === purchaseVerdict ? existing?.helpful : undefined,
        focus,
        look: recordedLook && personal.restore(recordedLook, 'save') ? recordedLook : undefined,
      })
    } catch (error) {
      warn(saveProblem(error, 'Couldn’t save this item. Your check is still here. Please try again.'))
    } finally {
      setBuying(false)
    }
  }
  return { buying, bookmarking, loading, recorded, bookmark, skip, confirmPurchase, buy }
}
