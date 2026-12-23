import type { RefObject } from 'react'
import type { ScrollView } from 'react-native'
import { forgetChecks, personalChecks, resumeSaved } from './checks'
import { upsertEntry, type ShoppingEntry } from './journal'
import { hasOutfitBase } from './outfitBase'
import type { PageActions } from './pageActions'
import { examples } from './purchase'
import { removedMedia } from './removedMedia'
import type { HomeState, SaveActions } from './saveActions'
import { isPersonal, type Data, type Piece } from './stylist'
import {
  droppedEntries,
  forgetPieces,
  importPieces,
  importSummary,
  returnPiece,
  savePiece,
  setLaundry,
  setPrices,
  setStored,
} from './wardrobeEdits'

type Context = {
  home: HomeState
  saves: Pick<SaveActions, 'change' | 'reversible'>
  navigate: Pick<PageActions, 'go' | 'inspect'>
  scroller: RefObject<ScrollView | null>
  screenHeight: number
}

export function itemActions({ home, saves, navigate, scroller, screenHeight }: Context) {
  const { data, page, styling, notices } = home
  const { tab, session, setSession, setBrowseSamples, setSavedPage, open } = page
  const { style, pin, kept, todaySamples, refresh } = styling
  const { change, reversible } = saves
  const { go, inspect } = navigate
  const { notify } = notices
  const entries = data.shopping ?? []
  const ownsPin = data.items.some((p) => p.id === pin && isPersonal(p))
  function changeLaundry(ids: string[], laundry: boolean) {
    const count = new Set(ids).size
    const noun = count === 1 ? '1 item' : count + ' items'
    reversible(
      setLaundry(data, ids, laundry),
      noun + (laundry ? ' in the laundry' : ' ready to wear'),
      true,
    )
  }
  function putAway(ids: string[], stored: boolean) {
    const noun = ids.length === 1 ? '1 item' : ids.length + ' items'
    reversible(setStored(data, ids, stored), noun + (stored ? ' put away' : ' back in use'), true)
  }
  function updateShopping(shopping: ShoppingEntry[]) {
    const removed = droppedEntries(entries, shopping)
    if (removed.length)
      setSession((s) =>
        forgetChecks(
          s,
          removed.map((e) => e.piece.id),
        ),
      )
    change({ ...data, shopping })
  }
  // The shopping list on Saved says what happened to an entry, and can take it back.
  function changeShopping(shopping: ShoppingEntry[]) {
    const [removed] = droppedEntries(entries, shopping)
    const moved = shopping.find((next) =>
      entries.some((e) => e.piece.id === next.piece.id && e.status !== next.status),
    )
    if (!removed && !moved) return updateShopping(shopping)
    const from = removed?.status === 'wish' ? 'wishlist' : 'shopping history'
    const summary = removed
      ? 'Removed from your ' + from
      : moved?.status === 'wish'
        ? 'Moved to your wishlist'
        : 'Moved to history as skipped'
    const next = { ...data, shopping }
    // As with clothes, an entry whose photo files go with it can't come back.
    if (removedMedia(data, next).length) {
      updateShopping(shopping)
      return notify(summary)
    }
    if (removed) setSession((s) => forgetChecks(s, [removed.piece.id]))
    reversible(next, summary)
  }
  function record(entry: ShoppingEntry) {
    updateShopping(upsertEntry(entries, entry))
    notify(entry.status === 'wish' ? 'Saved to your wishlist' : 'Skip recorded in shopping history')
    setSavedPage('Shopping')
  }
  function reopen(entry: ShoppingEntry) {
    const index = examples.findIndex((p) => p.id === entry.piece.id)
    if (index < 0 && !isPersonal(entry.piece)) return notify('Photo unavailable')
    setSession((s) => resumeSaved(s, entry, index))
    go('Shopping')
  }
  function bringGuest(next: Data, summary: string, stay = false) {
    reversible(next, summary, true)
    const added = next.items.length > data.items.length
    if (added) {
      setBrowseSamples(false)
      setSession(personalChecks)
    } else if (next.saved.length > data.saved.length) setSavedPage('Outfits')
    else setSavedPage(next.shopping === data.shopping ? 'Worn' : 'Shopping')
    const planned = next.plan !== data.plan && next.worn === data.worn
    if (stay) open('profile')
    else go(added ? 'Wardrobe' : planned && next.saved === data.saved ? 'Planner' : 'Saved')
  }
  function addBatch(pieces: Piece[]) {
    const { next, added } = importPieces(data, pieces)
    change(next)
    setBrowseSamples(false)
    refresh(next, style, ownsPin ? pin : undefined, todaySamples ? [] : kept)
    setSession(personalChecks)
    if ((tab === 'Shopping' && session.check) || (tab === 'Planner' && screenHeight < 640)) {
      // Show the updated outfit or next missing piece immediately. A toast
      // can cover the next action on compact screens.
      scroller.current?.scrollTo({ y: 0, animated: false })
      return
    }
    if (added && tab === 'Wardrobe') scroller.current?.scrollTo({ y: 0, animated: false })
    // Today already shows the new outfit, and the wardrobe links to it.
    const wearable = next.items.filter((p) => isPersonal(p) && !p.laundry && !p.stored)
    notify(
      importSummary(added, pieces.length),
      undefined,
      added && (tab === 'Shopping' || tab === 'Saved') && hasOutfitBase(wearable)
        ? { label: 'See outfits', on: () => go('Today') }
        : undefined,
    )
  }
  function editItem(p: Piece, purchase?: ShoppingEntry) {
    const { next, exists, boughtLook } = savePiece(data, p, purchase)
    change(next)
    if (!exists) setBrowseSamples(false)
    refresh(
      next,
      style,
      (p.laundry && pin === p.id) || (!exists && !ownsPin) ? undefined : pin,
      !exists && todaySamples ? [] : kept,
    )
    if (boughtLook) setSavedPage('Outfits')
    if (!exists && !purchase) {
      setSession(personalChecks)
      if (tab === 'Shopping' && session.check) {
        scroller.current?.scrollTo({ y: 0, animated: false })
        return
      }
    }
    notify(exists ? 'Item updated' : boughtLook ? 'Item added and outfit saved' : 'Added to wardrobe')
    if (!exists && (purchase || !session.check || tab !== 'Shopping')) inspect(p)
  }
  // A find bought later goes straight from the shopping list to the wardrobe.
  function buy(p: Piece, purchase: ShoppingEntry) {
    setSession((s) => forgetChecks(s, [p.id]))
    editItem(p, purchase)
  }
  function setPrice(item: Piece, paidCents?: number) {
    const next = { ...item, paidCents }
    change({ ...data, items: data.items.map((p) => (p.id === item.id ? next : p)) })
    page.select(next)
    open('item')
  }
  function addPrices(prices: ReadonlyMap<string, number>) {
    reversible(
      setPrices(data, prices),
      prices.size === 1 ? 'Price added' : prices.size + ' prices added',
    )
  }
  function remove(ids: string[]) {
    setSession((s) => forgetChecks(s, ids))
    const next = forgetPieces(data, ids)
    const samples = data.items.every((p) => !ids.includes(p.id) || !isPersonal(p))
    const summary =
      ids.length === 1
        ? 'Item removed'
        : samples
          ? 'Sample wardrobe cleared'
          : ids.length + ' items removed'
    // Removing a piece also deletes its photo files, so only a piece without
    // them can come back.
    if (!removedMedia(data, next).length) return reversible(next, summary, true)
    change(next)
    refresh(next, style, pin && !ids.includes(pin) ? pin : undefined)
    notify(summary)
  }
  function giveBack(id: string) {
    setSession((s) => forgetChecks(s, [id]))
    reversible(returnPiece(data, id, Date.now()), 'Marked as returned', true)
  }
  return {
    addPrices,
    changeLaundry,
    putAway,
    updateShopping,
    changeShopping,
    record,
    reopen,
    bringGuest,
    addBatch,
    editItem,
    buy,
    setPrice,
    remove,
    giveBack,
  }
}
export type ItemActions = ReturnType<typeof itemActions>
