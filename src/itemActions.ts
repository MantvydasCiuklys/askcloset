import type { RefObject } from 'react'
import type { ScrollView } from 'react-native'
import { forgetChecks, personalChecks, resumeSaved } from './checks'
import { upsertEntry, type ShoppingEntry } from './journal'
import type { PageActions } from './pageActions'
import { examples } from './purchase'
import type { HomeState, SaveActions } from './saveActions'
import { isPersonal, type Data, type Piece } from './stylist'
import {
  droppedEntries,
  forgetPieces,
  importPieces,
  importSummary,
  savePiece,
  setLaundry,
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
    } else setSavedPage(next.saved.length > data.saved.length ? 'Outfits' : 'Shopping')
    if (stay) open('profile')
    else go(added ? 'Wardrobe' : 'Saved')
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
    notify(importSummary(added, pieces.length))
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
  function remove(ids: string[]) {
    setSession((s) => forgetChecks(s, ids))
    const next = forgetPieces(data, ids)
    change(next)
    refresh(next, style, pin && !ids.includes(pin) ? pin : undefined)
    notify(ids.length === 1 ? 'Item removed' : 'Sample wardrobe cleared')
  }
  return { changeLaundry, updateShopping, record, reopen, bringGuest, addBatch, editItem, remove }
}
export type ItemActions = ReturnType<typeof itemActions>
