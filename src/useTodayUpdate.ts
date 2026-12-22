import { useEffect, useRef } from 'react'
import type { useNotice } from './Notice'
import type { SaveActions } from './saveActions'
import { localDate, type Data } from './stylist'
import { useClock, useWeatherUpdate } from './TodayHeader'
import type { PageState } from './usePageState'
import type { SaveIssue } from './useSaving'
import type { Styling } from './useStyling'

type Options = Pick<PageState, 'tab' | 'modal'> &
  Pick<Styling, 'style' | 'pin' | 'kept' | 'generating' | 'refresh'> &
  Pick<SaveActions, 'change'> & {
    data: Data
    guest: boolean
    notice: ReturnType<typeof useNotice>['notice']
    issue: SaveIssue | undefined
  }

// Keep Today on the current date and weather while the app stays open.
export function useTodayUpdate(options: Options) {
  const { data, guest, tab, modal, notice, issue, change } = options
  const { style, pin, kept, generating, refresh } = options
  const now = useClock()
  const day = localDate(now)
  const displayedDay = useRef(day)
  const latestWeather = useWeatherUpdate(data.weather, now, !guest && tab === 'Today')
  useEffect(() => {
    // Never dismiss an editor or invalidate an Undo just because time passed.
    if (modal || notice || generating || issue || tab !== 'Today') return
    const weather = latestWeather?.updated
    const newDay = displayedDay.current !== day
    if (newDay) displayedDay.current = day
    if (!weather && !newDay) return
    const next = weather ? { ...data, weather } : data
    if (weather) change(next)
    if (
      newDay ||
      (weather && (weather.temp !== data.weather.temp || weather.condition !== data.weather.condition))
    )
      refresh(next, style, pin)
  }, [tab, data, style, pin, day, kept, latestWeather, modal, notice, generating, issue])
  return { now, day, latestWeather }
}
