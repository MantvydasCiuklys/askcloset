import { useEffect, useRef, useState } from 'react'
import { shoppingHome, switchCheck } from './checks'
import { closeTopDialog, watchDialogs } from './Dialog.web'
import type { Tab } from './Navigation'
import type { PageActions } from './pageActions'
import { createPageHistory, pageFromHash, type View } from './pageHistory'
import type { PageState } from './usePageState'

// A link that names an example or a shared product always opens Shopping.
export const firstPage = (): Tab =>
  window.location.search ? 'Shopping' : pageFromHash(window.location.hash)

// navigator.userActivation can carry over from the page that linked here.
let acted = false
for (const type of ['pointerdown', 'keydown', 'click'])
  window.addEventListener(type, () => (acted = true), { capture: true, once: true })

export function usePageHistory(page: PageState, go: PageActions['go']) {
  const { tab, session, setSession, picking } = page
  const view: View =
    tab !== 'Shopping'
      ? { tab }
      : session.example
        ? { tab, example: session.index }
        : session.check
          ? { tab, check: session.check.piece.id }
          : { tab }

  function show(next: View) {
    // Choosing an outfit for a day starts in the planner. Return to that day.
    go(next.tab, next.tab === 'Planner' ? picking : undefined)
    if (next.tab !== 'Shopping') return
    setSession((current) => {
      const home = shoppingHome(current)
      if (next.example !== undefined) return { ...home, index: next.example, example: true }
      return next.check ? switchCheck(home, next.check) : home
    })
  }

  const latest = useRef({ view, show })
  useEffect(() => {
    latest.current = { view, show }
  })
  const [pages] = useState(() =>
    createPageHistory(window, {
      view: () => latest.current.view,
      show: (next) => latest.current.show(next),
      closeSheet: closeTopDialog,
      acted: () => acted,
    }),
  )

  const [schedule] = useState(() => {
    let timer: number | undefined
    // One action can replace a sheet and change the page. Wait for all of it.
    return () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(pages.sync)
    }
  })
  useEffect(() => {
    pages.start()
    const moved = () => {
      pages.moved()
      schedule()
    }
    window.addEventListener('popstate', moved)
    const unwatch = watchDialogs(schedule)
    return () => {
      window.removeEventListener('popstate', moved)
      unwatch()
    }
  }, [pages, schedule])
  useEffect(schedule, [schedule, view.tab, view.example, view.check])
}
