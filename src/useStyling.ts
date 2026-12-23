import { useEffect, useRef, useState, type RefObject } from 'react'
import type { ScrollView } from 'react-native'
import { outfitSignature } from './dailyRanking'
import { completeOutfit } from './outfitBase'
import { dateOf } from './planDates'
import { tripWeather } from './packing'
import { refine } from './service'
import {
  isPersonal,
  localDate,
  keyFor,
  partOf,
  recommend,
  stylingItems,
  type Data,
  type Look,
  type Occasion,
  type Style,
} from './stylist'
import type { PageState } from './usePageState'
import { weatherFor } from './weatherStatus'
import { defaultOccasion } from './weekPlan'

type Options = {
  data: Data
  page: Pick<PageState, 'close' | 'setDetail' | 'picking'>
  mobile: boolean
  scroller: RefObject<ScrollView | null>
  notify: (text: string) => void
}

// Whoever planned today has already decided, so their outfit opens first and the
// new ideas follow it. Once something is worn, the day is settled.
export function planFirst(data: Data, looks: Look[]) {
  const day = localDate()
  const planned = data.plan[day]
  if (!planned || data.worn?.some((entry) => entry.date === day)) return looks
  const pieces = partOf(data.items, planned)
  const ready =
    pieces.length === planned.ids.length && completeOutfit(pieces) && !pieces.some((p) => p.laundry)
  // A sample plan does not belong among looks made of their own clothes.
  const owned = looks[0] && partOf(data.items, looks[0]).some(isPersonal)
  const key = keyFor(planned)
  if (!ready || !looks.length || pieces.some(isPersonal) !== owned || data.ratings[key] < 0) return looks
  return [planned, ...looks.filter((look) => keyFor(look) !== key)].slice(0, 5)
}

export function useStyling({ data, page, mobile, scroller, notify }: Options) {
  const { close, setDetail, picking } = page
  const [style, setStyle] = useState<Style>(data.preference)
  const [pin, setPin] = useState<string>()
  const [kept, setKept] = useState<string[]>([])
  const stylingRequest = useRef(0)
  const [looks, setLooks] = useState<Look[]>(() => planFirst(data, recommend(data, style, undefined, 0)))
  const [index, setIndex] = useState(0)
  const [generating, setGenerating] = useState(false)
  const round = useRef(0)
  const look = looks[index]
  const todayItems = stylingItems(data.items, pin ?? look?.ids[0])
  const todaySamples = !!todayItems.length && !isPersonal(todayItems[0])
  const [chosen, setChosen] = useState<{ day: string; occasion: Occasion }>()
  // Another day has its own occasion, which must not change the one for today.
  const occasion = !picking
    ? data.occasion
    : chosen?.day === picking
      ? chosen.occasion
      : (data.plan[picking]?.occasion ??
        (picking === localDate() ? data.occasion : defaultOccasion(picking)))
  // An outfit picked for a day in another season has to suit that season.
  function dressed(d: Data): Data {
    return picking
      ? { ...d, occasion, weather: tripWeather(d, picking) ?? weatherFor(dateOf(picking), d.weather) }
      : d
  }
  const { weather } = dressed(data)
  const season =
    weather === data.weather && occasion === data.occasion ? undefined : weather.temp + occasion
  const styled = useRef(season)
  useEffect(() => {
    if (styled.current === season) return
    styled.current = season
    const choices = recommend(dressed(data), style, pin, 0, undefined, kept)
    if (!choices.length) return
    cancelStyling()
    round.current = 0
    setLooks(picking || pin || kept.length ? choices : planFirst(data, choices))
    setIndex(0)
  })
  // Planning today on another page changes what this one opens with.
  const plan = data.plan[localDate()]
  const planKey = plan && keyFor(plan)
  const shownPlan = useRef(planKey)
  useEffect(() => {
    if (shownPlan.current === planKey) return
    shownPlan.current = planKey
    if (!planKey || pin || kept.length || picking || (look && keyFor(look) === planKey)) return
    const next = planFirst(data, looks)
    if (next === looks) return
    cancelStyling()
    setLooks(next)
    setIndex(0)
  })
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
    let choices = recommend(dressed(d), sty, id, 0, undefined, valid)
    // An edit can change a garment's category, making a pair impossible.
    if (!choices.length && valid.length) {
      valid = []
      choices = recommend(dressed(d), sty, id, 0)
    }
    // Another style or occasion asks for new ideas, not for the plan again.
    const same = sty === style && d.occasion === data.occasion
    setKept(valid)
    setLooks(same && !id && !valid.length && !picking ? planFirst(d, choices) : choices)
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
    const choices = recommend(dressed(data), style, fixed, 0, undefined, next)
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
    const options = recommend(dressed(data), style, pin, ++round.current, undefined, kept)
    const choices = alternatives(options, pin, kept)
    if (!choices.length)
      return notify(
        kept.length || pin
          ? 'Try unlocking a piece for more options.'
          : 'Add more pieces to unlock new combinations',
      )
    setGenerating(true)
    const picks = await refine(dressed(data), style, choices).catch(() => choices)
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
    occasion,
    chooseOccasion: (day: string, next: Occasion) => setChosen({ day, occasion: next }),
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
