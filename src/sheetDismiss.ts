import { createContext, useContext, useLayoutEffect } from 'react'

type Draft = { what: string; discard?: () => void }

export type DismissGuard = {
  back?: () => void
  draft?: Draft
  confirm: (draft: Draft) => void
}
export const DismissContext = createContext<DismissGuard | null>(null)

// Keep Android Back, Escape, the backdrop and the close button in sync.
// A nested step (for instance a palette) gets first refusal. No photos or
// draft data travel outside the owning editor.
export function useSheetDismiss(back?: () => void) {
  const guard = useContext(DismissContext)
  useLayoutEffect(() => {
    if (!guard || !back) return
    guard.back = back
    return () => {
      if (guard.back === back) delete guard.back
    }
  }, [guard, back])
}

export function useUnsavedSheet(dirty: boolean, what: string, discard?: () => void) {
  const guard = useContext(DismissContext)
  useLayoutEffect(() => {
    if (!guard || !dirty) return
    const draft = { what, discard }
    guard.draft = draft
    return () => {
      if (guard.draft === draft) delete guard.draft
    }
  }, [guard, dirty, what, discard])
  return (next: () => void) => {
    if (guard && dirty) guard.confirm({ what, discard: next })
    else next()
  }
}
