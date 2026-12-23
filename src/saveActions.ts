import { forgetChecks } from './checks'
import type { useNotice } from './Notice'
import { prunePacking } from './packing'
import { removedMedia } from './removedMedia'
import type { Data, Weather } from './stylist'
import type { PageState } from './usePageState'
import type { Saving } from './useSaving'
import type { Styling } from './useStyling'
import { staleEntries } from './wardrobeEdits'

// One render's view of the home screen. Actions close over its data on
// purpose: undo restores the wardrobe exactly as it was when the edit began.
export type HomeState = {
  data: Data
  page: PageState
  styling: Styling
  saving: Saving
  notices: Pick<ReturnType<typeof useNotice>, 'notify' | 'clearNotice'>
}

export function saveActions(home: HomeState, setData: (next: Data) => void) {
  const { data, page, styling, saving, notices } = home
  const { style, pin, refresh } = styling
  const { saveAttempt, store } = saving
  const { notify, clearNotice } = notices
  function change(edited: Data) {
    const next = prunePacking(edited, data)
    // A later edit invalidates the previous undo action.
    clearNotice()
    setData(next)
    void store(next, false, removedMedia(data, next))
  }
  function reversible(next: Data, text: string, restyle = false) {
    change(next)
    if (restyle) {
      const currentPin = next.items.find((p) => p.id === pin && !p.laundry && !p.stored)
      refresh(next, style, currentPin?.id)
    }
    const version = saveAttempt.current
    notify(text, () => {
      if (version !== saveAttempt.current) return clearNotice()
      change(data)
      if (restyle) refresh(data, style, pin)
      notify('Change undone')
    })
  }
  function adoptTabChanges(next: Data, combined: boolean) {
    const stale = staleEntries(data.shopping ?? [], next)
    // Keep live store checks. Old receipts may now refer to removed photos.
    page.setSession((s) =>
      forgetChecks(
        s,
        stale.map(({ piece }) => piece.id),
      ),
    )
    page.pickFor(undefined)
    page.editDay(undefined)
    page.filterHistory(undefined)
    page.select(undefined)
    clearNotice()
    setData(next)
    refresh(next, next.preference, undefined, [])
    saving.setIssue(undefined)
    void store(next, true)
    notify(combined ? 'Wardrobe changes saved' : 'Using the saved wardrobe')
  }
  // Unlike a second tab, another device isn't in front of the owner. Leave the
  // page as it is unless it shows something that is gone.
  function adoptAccountChanges(next: Data, combined: boolean) {
    const wearable = new Set(next.items.flatMap((p) => (p.laundry || p.stored ? [] : p.id)))
    const { item, detail } = page
    setData(next)
    if (combined) void store(next)
    page.setSession((s) =>
      forgetChecks(
        s,
        staleEntries(data.shopping ?? [], next).map(({ piece }) => piece.id),
      ),
    )
    if (
      styling.looks.some((look) => look.ids.some((id) => !wearable.has(id))) ||
      (!styling.looks.length && wearable.size) ||
      detail?.ids.some((id) => !wearable.has(id)) ||
      (item && !next.items.some((p) => p.id === item.id))
    )
      refresh(next, style, pin && wearable.has(pin) ? pin : undefined)
    notify(combined ? 'Combined with changes from another device' : 'Updated from another device')
  }
  function changeWeather(weather: Weather) {
    const next = { ...data, weather }
    change(next)
    refresh(next, style, pin)
  }
  function savePreferences(next: Data) {
    change(next)
    refresh(next, next.preference, undefined)
    notify('Preferences saved')
  }
  return { change, reversible, adoptTabChanges, adoptAccountChanges, changeWeather, savePreferences }
}
export type SaveActions = ReturnType<typeof saveActions>
