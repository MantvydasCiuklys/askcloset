import { useRef, useState, type RefObject } from 'react'
import type { ScrollView } from 'react-native'
import { outfitSignature } from './dailyRanking'
import { refine } from './service'
import {
  isPersonal,
  keyFor,
  partOf,
  recommend,
  stylingItems,
  type Data,
  type Look,
  type Style,
} from './stylist'
import type { PageState } from './usePageState'

type Options = {
  data: Data
  page: Pick<PageState, 'close' | 'setDetail'>
  mobile: boolean
  scroller: RefObject<ScrollView | null>
  notify: (text: string) => void
}

export function useStyling({ data, page, mobile, scroller, notify }: Options) {
  const { close, setDetail } = page
  const [style, setStyle] = useState<Style>(data.preference)
  const [pin, setPin] = useState<string>()
  const [kept, setKept] = useState<string[]>([])
  const stylingRequest = useRef(0)
  const [looks, setLooks] = useState<Look[]>(() => recommend(data, style, undefined, 0))
  const [index, setIndex] = useState(0)
  const [generating, setGenerating] = useState(false)
  const round = useRef(0)
  const look = looks[index]
  const todayItems = stylingItems(data.items, pin ?? look?.ids[0])
  const todaySamples = !!todayItems.length && !isPersonal(todayItems[0])
  // A slow response may refer to a different outfit, a previous selection
  // or a wardrobe the shopper has since edited.
  function cancelStyling() {
    stylingRequest.current++
    setGenerating(false)
  }
  function refresh(d: Data, sty: Style, id: string | undefined, keep = kept) {
    cancelStyling()
    round.current = 0
    const available = stylingItems(d.items, id ?? keep[0])
    let valid = keep.filter((key) => available.some((p) => p.id === key && !p.laundry))
    let choices = recommend(d, sty, id, 0, undefined, valid)
    // An edit can change a garment's category, making a pair impossible.
    if (!choices.length && valid.length) {
      valid = []
      choices = recommend(d, sty, id, 0)
    }
    setKept(valid)
    setLooks(choices)
    setStyle(sty)
    setPin(id)
    setIndex(0)
    setDetail(undefined)
    close()
  }
  function alternatives(choices: Look[], fixed: string | undefined, keep: string[]) {
    const required = new Set(fixed ? [fixed, ...keep] : keep)
    const signature = (l: Look) => outfitSignature(partOf(data.items, l), required)
    const current = signature(look)
    return choices.filter((l) => signature(l) !== current)
  }
  function choosePieces(next: string[], fixed: string | undefined) {
    if (!look) return
    cancelStyling()
    const choices = recommend(data, style, fixed, 0, undefined, next)
    if (!choices.length) return notify('Try a different combination of pieces.')
    round.current = 0
    setKept(next)
    setPin(fixed)
    // Keep the current outfit on screen while the user picks more pieces.
    // Releasing the last sample pin restores their own wardrobe.
    if (todaySamples && data.items.some(isPersonal) && !fixed && !next.length) {
      setLooks(choices)
      setIndex(0)
    } else {
      const other = alternatives(choices, fixed, next).slice(0, 4)
      const currentIndex = Math.min(index, other.length)
      other.splice(currentIndex, 0, look)
      setLooks(other)
      setIndex(currentIndex)
    }
  }
  async function generate() {
    if (!look || generating) return
    const request = ++stylingRequest.current
    const options = recommend(data, style, pin, ++round.current, undefined, kept)
    const choices = alternatives(options, pin, kept)
    if (!choices.length)
      return notify(
        kept.length || pin
          ? 'Try unlocking a piece for more options.'
          : 'Add more pieces to unlock new combinations',
      )
    setGenerating(true)
    const picks = await refine(data, style, choices).catch(() => choices)
    if (stylingRequest.current !== request) return
    setGenerating(false)
    setLooks(data.ratings[keyFor(look)] < 0 ? picks : [...picks.slice(0, 4), look])
    setIndex(0)
    if (mobile) scroller.current?.scrollTo({ y: 0, animated: true })
  }
  // Unlike refresh, show exactly these looks instead of ranking new ones.
  function showSwap(swapped: { looks: Look[]; fixed: string | undefined; kept: string[] }) {
    setLooks(swapped.looks)
    setIndex(0)
    setPin(swapped.fixed)
    setKept(swapped.kept)
    round.current = 0
  }
  return {
    style,
    pin,
    kept,
    looks,
    look,
    index,
    setIndex,
    generating,
    todayItems,
    todaySamples,
    cancelStyling,
    refresh,
    choosePieces,
    generate,
    showSwap,
  }
}
export type Styling = ReturnType<typeof useStyling>
