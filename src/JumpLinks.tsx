import React, { useEffect } from 'react'
import { Platform } from 'react-native'
import type { Tab } from './Navigation'

function content() {
  document.getElementById('page-content')?.focus({ preventScroll: true })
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

export function JumpLinks({ tab }: { tab: Tab }) {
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
