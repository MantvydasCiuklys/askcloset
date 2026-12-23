import { useState, type Dispatch, type SetStateAction } from 'react'
import type { Capture } from './capture'
import { openCheck, type Session } from './checks'
import type { Idea } from './purchase'
import type { Piece } from './stylist'

export type Panel =
  | 'edit'
  | 'describe'
  | 'describeEdit'
  | 'help'
  | 'crop'
  | 'scope'
  | 'pairs'
  | 'similar'
  | 'idea'
  | 'repeat'
  | 'compare'
  | 'match'
  | 'wish'
  | 'value'
  | 'skipped'
  | 'bought'
  | 'link'
  | 'store'
  | 'breakdown'
  | 'wishlistCompare'
  | 'recentCompare'
  | 'selectGarment'
  | 'clear'
  | 'scanFind'
  | 'find3d'
  | 'direct3d'
  | 'compare3d'
  | 'match3d'

type Options = {
  session: Session
  setSession: Dispatch<SetStateAction<Session>>
  canSwap: (look: Idea, piece: Piece) => boolean
}

export type ShoppingPanel = ReturnType<typeof useShoppingPanel>

// The open sheet and the drafts it works on. Closing always releases both.
export function useShoppingPanel({ session, setSession, canSwap }: Options) {
  const { check } = session
  const [panel, setPanel] = useState<Panel>()
  const [draft, setDraft] = useState<Capture>()
  const [active, select] = useState<Piece>()
  const [idea, view] = useState<Idea>()
  const [alternative, swap] = useState<Piece>()
  const [usingOwned, setOwned] = useState(false)
  const [draftUrl, setDraftUrl] = useState<string>()
  const [draftWords, setDraftWords] = useState<string>()
  function close() {
    setPanel(undefined)
    setDraft(undefined)
    setDraftUrl(undefined)
    setDraftWords(undefined)
    select(undefined)
    view(undefined)
    swap(undefined)
    if (session.shared !== undefined)
      setSession({ ...session, shared: undefined, sharedWords: undefined })
  }
  function showPhoto(shot: Capture, url?: string) {
    if (shot.outfit?.length) {
      setDraft(shot)
      setDraftUrl(url)
      setPanel('selectGarment')
    } else if (!shot.cutout) {
      setDraft(shot)
      setDraftUrl(url)
      setPanel('edit')
    } else setSession((s) => openCheck(s, { check: shot, url }))
  }
  function detail(p: Piece, type: 'match' | 'compare') {
    select(p)
    setPanel(type)
  }
  function showLook(look: Idea, replace?: Piece, owned = false) {
    view(look)
    const valid = replace && canSwap(look, replace)
    swap(valid ? replace : undefined)
    setOwned(!!valid && owned)
    setPanel('idea')
  }
  function edit(startCrop = false) {
    if (check?.piece.template) return setPanel('describeEdit')
    setDraft(check)
    setDraftUrl(session.url)
    setPanel(startCrop === true ? 'crop' : 'edit')
  }
  function openLink() {
    setDraftUrl(undefined)
    setPanel('link')
  }
  const otherPieces = check?.outfit?.length
    ? () => {
        setDraft(check)
        setDraftUrl(session.url)
        setPanel('selectGarment')
      }
    : undefined
  return {
    panel,
    setPanel,
    draft,
    setDraft,
    draftUrl,
    setDraftUrl,
    draftWords,
    setDraftWords,
    active,
    select,
    idea,
    view,
    alternative,
    usingOwned,
    close,
    showPhoto,
    detail,
    showLook,
    edit,
    openLink,
    otherPieces,
  }
}
