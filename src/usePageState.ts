import { useState } from 'react'
import { firstPage } from './usePageHistory'
import type { BasicChoice } from './basics'
import type { Session } from './checks'
import type { Tab } from './Navigation'
import type { Category, Look, Piece } from './stylist'

export type ModalName =
  | 'look'
  | 'build'
  | 'plan'
  | 'laundry'
  | 'profile'
  | 'accountCopy'
  | 'tabReview'
  | 'item'
  | 'purchase'
  | 'price'
  | 'weather'
  | 'edit'
  | 'delete'
  | 'swap'
  | 'add'
  | 'single'
  | 'scan'
  | 'outfitScan'
  | 'list'
  | 'basics'
  | 'replace'
  | 'video'
  | 'attach3d'
  | 'view3d'

export type SavedSection = 'Outfits' | 'Shopping' | 'Worn'

// Which page, sheet and selection are on screen. None of it is saved with the wardrobe.
export function usePageState() {
  const [tab, setTab] = useState<Tab>(firstPage)
  const [browseSamples, setBrowseSamples] = useState(false)
  // Opens the wardrobe on pieces that have not been worn lately.
  const [showResting, setShowResting] = useState(false)
  const [session, setSession] = useState<Session>({ index: 0 })
  const [savedPage, setSavedPage] = useState<SavedSection>('Outfits')
  const [historyFilter, filterHistory] = useState<string>()
  const [modal, open] = useState<ModalName>()
  const [item, select] = useState<Piece>()
  const [itemFromLook, setItemFromLook] = useState(false)
  const [detail, setDetail] = useState<Look>()
  const [editingDay, editDay] = useState<{ day: string; original: Look }>()
  const [picking, pickFor] = useState<string>()
  const [plannerDate, focusDate] = useState<string>()
  const [basicsCategory, suggestCategory] = useState<Category>()
  const [basicChoices, seedBasics] = useState<BasicChoice[]>([])
  const close = () => open(undefined)
  const add = () => open('add')
  // The pieces of an outfit that was just worn, or none for the whole wardrobe.
  const [washing, wash] = useState<string[]>()
  const reviewLaundry = () => {
    wash(undefined)
    open('laundry')
  }
  const washOutfit = (look: Look) => {
    wash(look.ids)
    open('laundry')
  }
  // The outfit whose pieces are being changed, or none for a new one.
  const [rebuilding, rebuild] = useState<Look>()
  const [buildingWith, buildWith] = useState<Piece>()
  const buildOutfit = (from?: Look, piece?: Piece) => {
    rebuild(from)
    buildWith(piece)
    open('build')
  }
  const [basicsFromAdd, cameFromAdd] = useState(false)
  function pickBasics(category?: Category, choices: BasicChoice[] = [], fromAdd = false) {
    cameFromAdd(fromAdd)
    seedBasics(choices)
    suggestCategory(typeof category === 'string' ? category : undefined)
    open('basics')
  }
  return {
    tab,
    setTab,
    showResting,
    setShowResting,
    browseSamples,
    setBrowseSamples,
    session,
    setSession,
    savedPage,
    setSavedPage,
    historyFilter,
    filterHistory,
    modal,
    open,
    close,
    add,
    reviewLaundry,
    washing,
    washOutfit,
    rebuilding,
    buildingWith,
    buildOutfit,
    item,
    select,
    itemFromLook,
    setItemFromLook,
    detail,
    setDetail,
    planned: detail ? editingDay : undefined,
    editDay,
    picking,
    pickFor,
    plannerDate,
    focusDate,
    basicsCategory,
    basicChoices,
    pickBasics,
    basicsFromAdd,
  }
}
export type PageState = ReturnType<typeof usePageState>
