import React from 'react'
import { View } from 'react-native'
import { Archive, Plus, Shirt, WashingMachine } from 'lucide-react-native'
import { Clothes, Empty } from './Collection'
import { DailyCard } from './Outfit'
import { completeOutfit } from './outfitBase'
import { untried } from './journal'
import type { OutfitActions } from './outfitActions'
import type { PageActions } from './pageActions'
import { PickSaved } from './PickSaved'
import { dateOf, dayLabel as labelForDay } from './planDates'
import { SavedToday } from './SavedToday'
import { closetItems, isPersonal, partOf, wardrobeGap, type Data, type Weather } from './stylist'
import { TodayHeader } from './TodayHeader'
import { Action, T, Tap, accent, center, lilac, muted, row, spread } from './ui'
import type { PageState } from './usePageState'
import type { Styling } from './useStyling'
import { Untried } from './Untried'
import { tripWeather } from './packing'
import { weatherFor, type WeatherUpdate } from './weatherStatus'
import { Yesterday } from './Yesterday'

type Props = {
  data: Data
  small: boolean
  now: Date
  day: string
  weatherUpdate?: WeatherUpdate
  page: PageState
  styling: Styling
  navigate: PageActions
  outfits: OutfitActions
}

export function TodayPage(props: Props) {
  const { data, small, now, day, weatherUpdate, page, styling, navigate, outfits } = props
  const { picking, open, add, reviewLaundry } = page
  const { style, pin, kept, looks, look, index, todayItems, todaySamples } = styling
  const { cancelStyling, choosePieces, refresh } = styling
  const { go, inspect, inspectPlan } = navigate
  const gap = todaySamples ? undefined : wardrobeGap(todayItems, pin ? [pin, ...kept] : kept)
  // The quickest start needs no photos and no typing.
  const empty = !data.items.length
  const washed = todayItems.some((p) => p.laundry)
  // Everything for a full look is owned, but some of it is out of season.
  const closet = closetItems(data.items)
  const away =
    closet.some((p) => p.stored) &&
    (!todayItems.length || (!!gap && !gap.laundry && !wardrobeGap(closet)))
  const fresh = untried(data, now)
  // What to say when there is no outfit, and the one thing that helps.
  const nothing = away
    ? {
        icon: Archive,
        title: 'Your clothes are put away',
        body: 'Take out what you want to wear this season.',
        label: 'Open wardrobe',
        on: () => go('Wardrobe'),
      }
    : washed
      ? {
          icon: WashingMachine,
          title: 'Everything’s in the laundry',
          body: 'Mark the pieces you’ve washed as clean to get a new look.',
          label: 'Review laundry',
          on: reviewLaundry,
        }
      : {
          icon: Shirt,
          title: 'Ready for a new look?',
          body: 'Add a top, bottoms and shoes or try a dress with shoes.',
          label: empty ? 'Pick basics' : 'Add item',
          on: empty ? () => page.pickBasics() : add,
        }
  // Half an outfit asks for what is missing before anything else.
  const finish =
    look && !todaySamples && !away && gap && !gap.laundry && gap.action
      ? { label: gap.action, on: () => page.pickBasics(gap.category) }
      : undefined
  return (
    <>
      {picking ? (
        <PickingHeader
          day={picking}
          trip={tripWeather(data, picking)}
          weather={data.weather}
          small={small}
          cancel={() => go('Planner', picking)}
        >
          <PickSaved
            data={data}
            day={picking}
            today={day}
            pick={(saved) => {
              cancelStyling()
              outfits.confirmPlan(picking, saved)
            }}
          />
        </PickingHeader>
      ) : (
        <TodayHeader
          shown={look}
          data={data}
          now={now}
          weatherUpdate={weatherUpdate}
          samples={todaySamples}
          view={inspectPlan}
          viewWorn={navigate.inspectLook}
          wear={outfits.wear}
          changeWeather={() => open('weather')}
        />
      )}
      {look && (todaySamples || gap?.hint) && !finish && (
        <WardrobeGapHint
          gap={gap}
          away={away ? () => go('Wardrobe') : undefined}
          samples={todaySamples}
          small={small}
          useMine={data.items.some(isPersonal) ? () => refresh(data, style, undefined, []) : undefined}
          page={page}
        />
      )}
      {look ? (
        <DailyCard
          data={picking ? { ...data, occasion: styling.occasion } : data}
          looks={looks}
          index={index}
          setIndex={(n) => {
            cancelStyling()
            styling.setIndex(n)
          }}
          style={style}
          pinned={data.items.find((p) => p.id === pin)}
          chooseOccasion={outfits.chooseOccasion}
          chooseStyle={(s) => refresh(data, s, pin)}
          onItem={(p) => {
            cancelStyling()
            inspect(p)
          }}
          rate={outfits.rate}
          finish={finish}
          wear={todaySamples || picking ? undefined : () => outfits.wear(look)}
          wash={() => page.washOutfit(look)}
          target={picking}
          kept={kept}
          toggleKeep={(id) => {
            if (pin === id) choosePieces(kept, undefined)
            else choosePieces(kept.includes(id) ? kept.filter((key) => key !== id) : [...kept, id], pin)
          }}
          clearKept={() => choosePieces([], undefined)}
          unpin={() => choosePieces(kept, undefined)}
          save={() => outfits.toggle(look)}
          generate={styling.generate}
          generating={styling.generating}
          open={(v) => {
            cancelStyling()
            page.setDetail(undefined)
            page.editDay(undefined)
            if (
              v === 'plan' &&
              picking &&
              !data.plan[picking] &&
              completeOutfit(partOf(data.items, look))
            )
              outfits.confirmPlan(picking, look)
            else open(v)
          }}
        />
      ) : (
        <Empty {...nothing}>
          {empty && (
            <Action
              label="Add my own"
              icon={Plus}
              secondary
              on={add}
              style={{ height: 44, paddingHorizontal: 18 }}
            />
          )}
        </Empty>
      )}
      {!picking && !todaySamples && (
        <Yesterday data={data} today={day} small={small} wear={outfits.wear} />
      )}
      {!picking && !todaySamples && (
        <SavedToday
          data={data}
          today={day}
          shown={look}
          view={navigate.inspectLook}
          all={() => go('Saved')}
        />
      )}
      {!picking && !todaySamples && fresh && (
        <Untried piece={fresh.piece} days={fresh.days} on={() => inspect(fresh.piece)} />
      )}
      {!!todayItems.length && (
        <Clothes
          items={todayItems}
          sample={todaySamples}
          onItem={inspect}
          onAdd={add}
          onAll={() => {
            page.setBrowseSamples(todaySamples)
            go('Wardrobe')
          }}
        />
      )}
    </>
  )
}

type PickingProps = {
  day: string
  weather: Weather
  // Chosen for the trip this day belongs to.
  trip?: Weather
  small: boolean
  cancel: () => void
  children: React.ReactNode
}

function PickingHeader({ day, weather, trip, small, cancel, children }: PickingProps) {
  const expected = trip ?? weatherFor(dateOf(day), weather)
  return (
    <View style={[spread, { marginBottom: small ? 12 : 18, gap: 10 }]}>
      <View style={{ flex: 1, gap: 5 }}>
        <T f="h" heading size={small ? 24 : 34}>
          Pick for {labelForDay(day)}
        </T>
        <T color={muted} size={14}>
          {expected === weather
            ? 'Using your current weather setting'
            : `Styled for ${expected.temp}°C, ${trip ? 'as set for your trip' : 'usual for the season'}`}
        </T>
        {children}
      </View>
      <Tap
        on={cancel}
        label="Cancel picking outfit"
        style={[center, { minHeight: 44, paddingHorizontal: 8 }]}
      >
        <T size={15} f="s" color={accent}>
          Cancel
        </T>
      </Tap>
    </View>
  )
}

type HintProps = {
  gap: ReturnType<typeof wardrobeGap>
  samples: boolean
  small: boolean
  useMine?: () => void
  page: Pick<PageState, 'add' | 'reviewLaundry' | 'pickBasics'>
  // Opens the wardrobe when the missing piece is only put away.
  away?: () => void
}

// Says what is missing for a full look, or that these are not their own clothes.
function WardrobeGapHint({ gap, away, samples, small, useMine, page }: HintProps) {
  return (
    <View
      style={[
        row,
        {
          gap: 10,
          marginBottom: small ? 12 : 15,
          backgroundColor: lilac,
          paddingVertical: small ? 6 : 12,
          paddingHorizontal: 12,
          borderRadius: 14,
        },
      ]}
    >
      {gap?.laundry ? <WashingMachine size={18} color={accent} /> : <Shirt size={18} color={accent} />}
      <T size={14} f="m" style={{ flex: 1, lineHeight: 20 }}>
        {samples
          ? small
            ? 'Sample wardrobe'
            : 'Styling the sample wardrobe'
          : away
            ? 'Some of your clothes are put away.'
            : gap?.hint}
      </T>
      {samples && useMine ? (
        <Tap label="Use mine" hint="Use my wardrobe" on={useMine} style={{ padding: 5 }}>
          <T color={accent} size={14} f="s">
            Use mine
          </T>
        </Tap>
      ) : away && !samples ? (
        <Tap
          label="Open wardrobe"
          on={away}
          style={{ padding: 5, minHeight: 44, justifyContent: 'center' }}
        >
          <T color={accent} size={14} f="s">
            Open
          </T>
        </Tap>
      ) : (
        <Tap
          label={samples ? 'Add yours' : gap?.laundry ? 'Review laundry' : gap?.action || 'Add clothes'}
          hint={gap?.laundry ? undefined : 'Add clothes for Today'}
          on={
            gap?.laundry
              ? page.reviewLaundry
              : gap?.category
                ? () => page.pickBasics(gap.category)
                : page.add
          }
          style={{ padding: 5, minHeight: 44, justifyContent: 'center' }}
        >
          <T color={accent} size={14} f="s">
            {samples
              ? 'Add yours'
              : gap?.laundry
                ? 'Laundry'
                : gap?.category
                  ? gap.action
                  : 'Add clothes'}
          </T>
        </Tap>
      )}
    </View>
  )
}
