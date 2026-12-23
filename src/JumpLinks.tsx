import React, { useEffect } from 'react'
import { Platform } from 'react-native'
import type { Tab } from './Navigation'

function content(quiet = false) {
  const page = document.getElementById('page-content')
  page?.toggleAttribute('data-quiet', quiet)
  page?.focus({ preventScroll: true })
}

function navigation() {
  const current = document.querySelector<HTMLElement>('#page-navigation [aria-pressed="true"]')
  current?.focus({ preventScroll: true })
}

// Keep the next Tab within the new page when activating a navigation button
// by keyboard. Pointer navigation should leave scrolling and focus alone.
export function enterPage(go: () => void) {
  const trigger = Platform.OS === 'web' ? document.activeElement : null
  const keyboard = trigger?.matches(':focus-visible')
  go()
  if (keyboard)
    requestAnimationFrame(() => {
      if (document.activeElement === trigger || document.activeElement === document.body) content()
    })
}

// An action by keyboard can remove or disable its own button, such as deleting a row or
// opening a result. The browser then drops focus, and the next Tab would start over
// at the logo. Return to the button if it is still there, or else to the page.
function keepPlace(event: KeyboardEvent) {
  if (event.key !== 'Enter' && event.key !== ' ') return
  const trigger = document.activeElement
  if (!(trigger instanceof HTMLElement) || trigger === document.body) return
  for (const delay of [150, 500, 1100])
    setTimeout(() => {
      if (document.activeElement !== document.body) return
      if (trigger.isConnected) trigger.focus({ preventScroll: true })
      // A button that is still disabled can't take focus yet.
      // Enter in a text field also comes from the keyboard on a phone screen, where a frame
      // around the whole page would only look odd.
      if (document.activeElement === document.body && !trigger.isConnected)
        content(trigger.matches('input, textarea'))
    }, delay)
}

export function JumpLinks({ tab }: { tab: Tab }) {
  useEffect(() => {
    if (Platform.OS !== 'web') return
    document.addEventListener('keydown', keepPlace, true)
    return () => document.removeEventListener('keydown', keepPlace, true)
  }, [])
  useEffect(() => {
    if (Platform.OS !== 'web') return
    const previous = document.title
    if (tab !== 'Shopping') document.title = tab + ' — AskCloset'
    return () => {
      document.title = previous
    }
  }, [tab])
  if (Platform.OS !== 'web') return null
  return (
    <>
      <a
        className="jump"
        href="#page-content"
        onClick={(event) => {
          event.preventDefault()
          content()
        }}
      >
        Skip to content
      </a>
      <a
        className="jump"
        href="#page-navigation"
        onClick={(event) => {
          event.preventDefault()
          navigation()
        }}
      >
        Skip to navigation
      </a>
    </>
  )
}
