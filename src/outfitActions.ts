import { swapPiece } from './lookSwap'
import { rememberTrip } from './packing'
import type { PageActions } from './pageActions'
import { acceptSuggestions, movePlan, type PlanChange } from './planChanges'
import { dayLabel as labelForDay } from './planDates'
import type { HomeState, SaveActions } from './saveActions'
import {
  isPersonal,
  localDate,
  partOf,
  type Look,
  type Occasion,
  type Piece,
  type Wear,
} from './stylist'
import { clearPlan, nameLook, rateLook, replaceSaved, toggleSaved } from './wardrobeEdits'
import { updateWears, wasWorn, wearOf } from './wear'

export function outfitActions(
  { data, page, styling, notices }: HomeState,
  { change, reversible }: Pick<SaveActions, 'change' | 'reversible'>,
  go: PageActions['go'],
) {
  const { open, close, picking, planned, setDetail } = page
  const { style, pin, kept, look, cancelStyling, refresh } = styling
  const { notify } = notices
  function toggle(l: Look) {
    const { next, added } = toggleSaved(data, l)
    reversible(next, added ? 'Outfit saved' : 'Removed from saved')
    if (added) page.setSavedPage('Outfits')
  }
  // Changing a saved outfit replaces it. A planned one goes back to its preview.
  function saveBuilt(next: Look, original?: Look) {
    if (original && planned) {
      setDetail(next)
      return open('look')
    }
    close()
    const saved = replaceSaved(data.saved, original, next)
    if (saved) reversible({ ...data, saved }, 'Outfit updated')
    else toggle(next)
  }
  function rename(look: Look, name: string) {
    const renamed = nameLook(data, look, name)
    // The open sheet shows the new name as its title, which says enough.
    setDetail(renamed.look)
    change(renamed.next)
  }
  function rate(n: number) {
    cancelStyling()
    const { next, rated } = rateLook(data, look, n)
    change(next)
    notify(rated ? 'Your next picks will reflect this' : 'Feedback removed')
  }
  function chooseOccasion(occasion: Occasion) {
    if (picking) return styling.chooseOccasion(picking, occasion)
    const next = { ...data, occasion }
    change(next)
    refresh(next, style, pin)
  }
  // A day in the past can be logged too, even if the clothes are now in the wash.
  function wear(look: Look, day = localDate()) {
    cancelStyling()
    const row = wearOf(look, day)
    const removing = wasWorn(data, row)
    const past = day < localDate()
    const pieces = partOf(data.items, look)
    if (
      !removing &&
      (pieces.length !== look.ids.length || pieces.some((p) => !isPersonal(p) || (!past && p.laundry)))
    )
      return
    close()
    reversible(
      updateWears(data, row, removing),
      removing
        ? 'Removed from wear history'
        : past
          ? 'Logged for ' + labelForDay(day)
          : 'Added to your wear history',
    )
  }
  function removeWear(entry: Wear) {
    reversible(updateWears(data, entry, true), 'Removed from wear history')
  }
  function confirmPlan(target: string, outfit: Look) {
    reversible(
      { ...data, plan: { ...data.plan, [target]: outfit } },
      'Planned for ' + labelForDay(target),
    )
    if (picking) go('Planner', target)
    else close()
  }
  function savePlans(suggestions: PlanChange) {
    const { plan, changed } = acceptSuggestions(data, suggestions)
    if (!changed.length) return notify('These plans have changed. Check the dates and try again.')
    const next = { ...data, plan }
    const range = suggestions.trip
    reversible(
      range ? rememberTrip(next, range, range.sample) : next,
      changed.length === 1 ? 'Planned for ' + labelForDay(changed[0]) : changed.length + ' days planned',
    )
  }
  function removePlan(date: string) {
    reversible(clearPlan(data, date), 'Removed from planner')
  }
  function removePlans(dates: string[]) {
    reversible(dates.reduce(clearPlan, data), dates.length + ' days cleared')
  }
  function moveOutfit(from: string, to: string) {
    const swapped = !!data.plan[to]
    reversible(
      { ...data, plan: movePlan(data.plan, from, to) },
      swapped ? 'Outfits swapped' : 'Moved to ' + labelForDay(to),
    )
  }
  function swapTo(replacement: Piece, current: Look, old: Piece, day: string) {
    const context = picking ? { ...data, occasion: styling.occasion } : data
    const swap = swapPiece(context, current, old, replacement, {
      day,
      planned: planned?.day,
      picking,
      style,
      pin,
      kept,
    })
    if (swap.preview) {
      setDetail(swap.preview)
      open('look')
      return
    }
    const moved = swap.context !== context
    if (moved && picking) styling.chooseOccasion(picking, current.occasion)
    else if (moved) change(swap.context)
    styling.showSwap(swap)
    go('Today', picking)
    notify(!moved ? 'Outfit updated' : 'Outfit updated · ' + current.occasion)
  }
  return {
    toggle,
    saveBuilt,
    rename,
    rate,
    chooseOccasion,
    wear,
    removeWear,
    confirmPlan,
    savePlans,
    removePlan,
    removePlans,
    moveOutfit,
    swapTo,
  }
}
export type OutfitActions = ReturnType<typeof outfitActions>
