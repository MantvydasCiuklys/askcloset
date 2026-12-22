import type { Capture } from './capture'
import type { WardrobeCheck } from './useWardrobeCheck'

export type ShoppingLayout = ReturnType<typeof shoppingLayout>

// One set of breakpoints for the toolbar, the result and the controls they share.
export function shoppingLayout(
  { width: w, height: h }: { width: number; height: number },
  check: Capture | undefined,
  { start, count, firstCheck, suggested }: WardrobeCheck,
) {
  const small = w < 640,
    stack = w < 920
  // Once a sample is chosen, keep the outfits in view on short phones.
  // The wardrobe switch stays next to Back. New checks follow the result.
  const focusedExample = !check && !start && (small || h < 760)
  const quickStart = firstCheck && !!check && !check.outfit?.length && !suggested
  const sideBar = quickStart && h < 500 && w >= 545
  const smallPhone = h < 635 && w < 500
  const resultView = !!check && !!count && !suggested
  const wideResult = resultView && w >= 1000 && h >= 520
  const shortResult = resultView && w >= 545 && h < 520
  return {
    w,
    small,
    stack,
    focusedExample,
    quickStart,
    sideBar,
    smallPhone,
    resultView,
    wideResult,
    shortResult,
  }
}
