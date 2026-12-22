import type { RefObject } from 'react'
import type { ScrollView } from 'react-native'
import type { Tab } from './Navigation'
import type { Look, Piece } from './stylist'
import type { PageState } from './usePageState'

export function pageActions(
  page: PageState,
  cancelStyling: () => void,
  scroller: RefObject<ScrollView | null>,
) {
  const { modal, planned, open, close, select, editDay, setDetail } = page
  function go(t: Tab, target?: string) {
    cancelStyling()
    page.pickFor(t === 'Today' ? target : undefined)
    page.focusDate(t === 'Planner' ? target : undefined)
    editDay(undefined)
    page.setShowResting(false)
    close()
    page.setTab(t)
    setDetail(undefined)
    scroller.current?.scrollTo({ y: 0, animated: false })
  }
  function inspect(p: Piece) {
    // LookDetails asks before discarding an unsaved plan swap. Return to the
    // saved version after inspection so closing the item cannot restore a discarded swap.
    page.setItemFromLook(modal === 'look')
    if (modal === 'look' && planned) setDetail(planned.original)
    select(p)
    open('item')
  }
  function inspectPlan(look: Look, day: string) {
    editDay({ day, original: look })
    setDetail(look)
    open('look')
  }
  function inspectLook(l: Look) {
    editDay(undefined)
    setDetail(l)
    open('look')
  }
  return { go, inspect, inspectPlan, inspectLook }
}
export type PageActions = ReturnType<typeof pageActions>
