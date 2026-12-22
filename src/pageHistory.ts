import type { Tab } from './Navigation'

// What Back and Forward can return to. A check stays on this device in memory,
// so its entry holds an id only. It never holds a photo, link, name or price.
export type View = { tab: Tab; example?: number; check?: string }
export type Entry = View & { sheet?: true }

const slot = 'askcloset'
const pages: Record<string, Tab> = {
  '#today': 'Today',
  '#wardrobe': 'Wardrobe',
  '#saved': 'Saved',
  '#planner': 'Planner',
}

export function pageFromHash(hash: string): Tab {
  return pages[hash.toLowerCase()] ?? 'Shopping'
}

export function hashFor(tab: Tab) {
  return Object.keys(pages).find((hash) => pages[hash] === tab) ?? ''
}

const inDetail = (view: View) => view.example !== undefined || view.check !== undefined
const samePage = (a: View, b: View) => a.tab === b.tab && inDetail(a) === inDetail(b)
const sameView = (a: View, b: View) => samePage(a, b) && a.example === b.example && a.check === b.check

type Browser = Pick<Window, 'history' | 'location'>

function read({ history, location }: Browser): Entry {
  return history.state?.[slot] ?? { tab: pageFromHash(location.hash) }
}

function write({ history, location }: Browser, how: 'pushState' | 'replaceState', entry: Entry) {
  history[how]({ [slot]: entry }, '', location.pathname + location.search + hashFor(entry.tab))
}

/**
 * Keeps the browser history in step with the page and its sheets. An open
 * sheet, or a stack of them, owns one extra entry so that Back closes it.
 */
export function createPageHistory(
  browser: Browser,
  app: {
    view: () => View
    show: (view: View) => void
    closeSheet?: () => (() => void) | undefined
    // False until the first tap or key press in this document.
    acted?: () => boolean
    // True once this document is being replaced, such as at sign-out.
    leaving?: () => boolean
  },
) {
  // history.back() is asynchronous. Wait for it before adding another entry.
  let returning = false

  function sync() {
    // Going back now would cancel the reload that hides the last account.
    if (returning || app.leaving?.()) return
    const entry = read(browser)
    const view = app.view()
    const sheet = !!app.closeSheet?.()
    if (entry.sheet && !sheet) {
      if (samePage(entry, view)) {
        returning = true
        browser.history.back()
        return
      }
      // The sheet led to another page. Its entry becomes that page.
      write(browser, 'replaceState', view)
    } else if (!samePage(entry, view))
      // A link can open an example directly. Back then returns to that link.
      write(browser, app.acted?.() === false ? 'replaceState' : 'pushState', view)
    else if (!sameView(entry, view))
      write(browser, 'replaceState', entry.sheet ? { ...view, sheet: true } : view)
    if (sheet && !read(browser).sheet) write(browser, 'pushState', { ...view, sheet: true })
  }

  return {
    // A reload loses sheets and unsaved checks. Describe what is on screen now,
    // and step off the entry of a lost sheet so that it never costs a Back.
    start() {
      const lost = !!read(browser).sheet
      write(browser, 'replaceState', app.view())
      if (!lost) return
      returning = true
      browser.history.back()
    },
    sync,
    moved() {
      if (returning) {
        returning = false
        sync()
        return
      }
      const close = app.closeSheet?.()
      // The sheet may ask about unsaved edits, or step back within itself.
      if (close) close()
      else {
        const entry = read(browser)
        if (!sameView(entry, app.view())) app.show(entry)
      }
    },
  }
}
