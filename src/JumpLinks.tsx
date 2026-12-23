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
let waiting: ReturnType<typeof setInterval> | undefined
function keepPlace(event: KeyboardEvent) {
  if (event.key !== 'Enter' && event.key !== ' ') return
  const trigger = document.activeElement
  if (!(trigger instanceof HTMLElement) || trigger === document.body) return
  // Saving or restyling can keep the button disabled for a moment, longer on a slow device.
  const typing = trigger.matches('input, textarea')
  let tries = 0
  clearInterval(waiting)
  waiting = setInterval(() => {
    tries++
    if (document.activeElement === document.body) {
      // Enter in a text field also comes from the keyboard on a phone screen. Don't open
      // that keyboard again, or draw a frame around the whole page.
      if (!trigger.isConnected) content(typing)
      else if (!typing) trigger.focus({ preventScroll: true })
    }
    if (tries > 40) clearInterval(waiting)
  }, 150)
}

export function JumpLinks({ tab }: { tab: Tab }) {
  useEffect(() => {
    if (Platform.OS !== 'web') return
    // A tap or click means the person has moved on.
    const stop = () => clearInterval(waiting)
    document.addEventListener('keydown', keepPlace, true)
    document.addEventListener('pointerdown', stop, true)
    return () => {
      stop()
      document.removeEventListener('keydown', keepPlace, true)
      document.removeEventListener('pointerdown', stop, true)
    }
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
