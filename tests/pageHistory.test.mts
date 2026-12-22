import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPageHistory, hashFor, pageFromHash, type View } from '../src/pageHistory.ts'

// A small stand-in for window: entries, a position and an asynchronous back().
function phone(hash = '', kept?: { state: unknown; url: string }[]) {
  const entries = kept ?? [{ state: null as unknown, url: '/' + hash }]
  let at = entries.length - 1
  let pending = 0
  let view: View = { tab: pageFromHash(hash) }
  let leaving = false
  const sheets: (() => void)[] = []
  const browser = {
    history: {
      get state() {
        return entries[at].state
      },
      pushState(state: unknown, _: string, url: string) {
        entries.splice(++at, Infinity, { state: structuredClone(state), url })
      },
      replaceState(state: unknown, _: string, url: string) {
        entries[at] = { state: structuredClone(state), url }
      },
      back: () => void pending--,
    },
    location: {
      pathname: '/',
      search: '',
      get hash() {
        return entries[at].url.slice(1)
      },
    },
  }
  const pages = createPageHistory(browser as unknown as Window, {
    view: () => view,
    show: (next) => (view = { ...next }),
    closeSheet: () => sheets.at(-1),
    leaving: () => leaving,
  })
  function travel(steps: number) {
    at += steps
    assert.ok(entries[at], 'left the app')
    pages.moved()
    settle()
  }
  function settle() {
    pages.sync()
    while (pending) {
      const steps = pending
      pending = 0
      travel(steps)
    }
  }
  pages.start()
  settle()
  return {
    entries,
    sheets,
    travel,
    settle,
    get url() {
      return entries[at].url
    },
    get view() {
      return { tab: view.tab, ...(view.check && { check: view.check }) }
    },
    leave() {
      leaving = true
    },
    show(next: View) {
      view = next
      settle()
    },
    open(close = () => void sheets.pop()) {
      sheets.push(close)
      settle()
    },
    close() {
      sheets.pop()
      settle()
    },
  }
}

test('addresses name a page and unknown fragments open Shopping', () => {
  for (const tab of ['Today', 'Wardrobe', 'Saved', 'Planner'] as const)
    assert.equal(pageFromHash(hashFor(tab)), tab)
  assert.equal(hashFor('Shopping'), '')
  assert.equal(pageFromHash('#/sso-callback'), 'Shopping')
})

test('Back and Forward move between pages', () => {
  const app = phone()
  app.show({ tab: 'Today' })
  app.show({ tab: 'Wardrobe' })
  assert.equal(app.url, '/#wardrobe')
  app.travel(-1)
  assert.deepEqual(app.view, { tab: 'Today' })
  app.travel(-1)
  assert.deepEqual(app.view, { tab: 'Shopping' })
  app.travel(2)
  assert.deepEqual(app.view, { tab: 'Wardrobe' })
  assert.equal(app.entries.length, 3)
})

test('Back closes one sheet and keeps the page below it', () => {
  const app = phone('#wardrobe')
  app.open()
  assert.equal(app.entries.length, 2)
  app.travel(-1)
  assert.equal(app.sheets.length, 0)
  assert.deepEqual(app.view, { tab: 'Wardrobe' })
  // Closing with the button leaves no entry to press through.
  app.open()
  app.close()
  assert.equal(app.entries.length, 2)
  app.show({ tab: 'Saved' })
  app.travel(-1)
  assert.deepEqual(app.view, { tab: 'Wardrobe' })
})

test('stacked sheets and unsaved edits each take one Back', () => {
  const app = phone('#today')
  app.open()
  app.open()
  app.travel(-1)
  assert.equal(app.sheets.length, 1)
  app.sheets.pop()
  let asked = 0
  app.open(() => void asked++)
  app.travel(-1)
  app.travel(-1)
  assert.equal(asked, 2)
  assert.equal(app.sheets.length, 1)
  assert.deepEqual(app.view, { tab: 'Today' })
})

test('an action in a sheet replaces its entry with the page it opens', () => {
  const app = phone('#wardrobe')
  app.open()
  app.sheets.pop()
  app.show({ tab: 'Today' })
  assert.equal(app.entries.length, 2)
  app.travel(-1)
  assert.deepEqual(app.view, { tab: 'Wardrobe' })
})

test('a check is one step from the shopping start, whichever find is on screen', () => {
  const app = phone()
  app.show({ tab: 'Shopping', check: 'a' })
  app.show({ tab: 'Shopping', check: 'b' })
  assert.equal(app.entries.length, 2)
  app.show({ tab: 'Planner' })
  app.travel(-1)
  assert.deepEqual(app.view, { tab: 'Shopping', check: 'b' })
  app.travel(-1)
  assert.deepEqual(app.view, { tab: 'Shopping' })
})

test('closing a sheet does not go back while the document is being replaced', () => {
  const app = phone('#wardrobe')
  app.open()
  const state = app.entries.map((entry) => entry.state)
  app.leave()
  app.close()
  assert.deepEqual(
    app.entries.map((entry) => entry.state),
    state,
  )
  assert.equal(app.url, '/#wardrobe')
})

test('a reload under an open sheet returns to its page without a spare entry', () => {
  const app = phone('#today')
  app.show({ tab: 'Wardrobe' })
  app.open()
  const reloaded = phone('#wardrobe', app.entries)
  assert.deepEqual(reloaded.view, { tab: 'Wardrobe' })
  reloaded.travel(-1)
  assert.deepEqual(reloaded.view, { tab: 'Today' })
})
