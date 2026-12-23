import React from 'react'
import { View, useWindowDimensions } from 'react-native'
import { ChevronRight, Plus, WashingMachine } from 'lucide-react-native'
import { FinishLook } from './FinishLook'
import { LookDetails, lookSplits } from './LookDetails'
import { replacements } from './lookSwap'
import type { OutfitActions } from './outfitActions'
import { completeOutfit } from './outfitBase'
import type { PageActions } from './pageActions'
import { dateOf } from './planDates'
import { PlanOutfit } from './PlanOutfit'
import { partOf, stylingItems, type Data, type Look, type Piece } from './stylist'
import { Action, Photo, Sheet, T, Tap, accent, ink, muted, row, tile } from './ui'
import type { PageState } from './usePageState'
import type { Styling } from './useStyling'
import { weatherFor } from './weatherStatus'

type Props = {
  data: Data
  look: Look
  day: string
  page: PageState
  outfits: OutfitActions
}

export function LookSheet({
  data,
  look,
  day,
  page,
  outfits,
  inspect,
}: Props & Pick<PageActions, 'inspect'>) {
  const { open } = page
  const { width, height } = useWindowDimensions()
  return (
    <Sheet title={look.title} close={page.close} width={lookSplits(width, height) ? 694 : 516}>
      <LookDetails
        data={data}
        look={look}
        today={day}
        picking={page.picking}
        planned={page.planned}
        inspect={inspect}
        swap={(p) => {
          page.select(p)
          open('swap')
        }}
        undo={page.setDetail}
        wear={outfits.wear}
        wash={page.washOutfit}
        edit={() => page.buildOutfit(look)}
        rename={(name) => outfits.rename(look, name)}
        save={outfits.toggle}
        plan={() => open('plan')}
        confirm={outfits.confirmPlan}
      />
    </Sheet>
  )
}

export function SwapSheet({ data, look, day, page, outfits, item }: Props & { item: Piece }) {
  // The forecast for another day is unknown, but a day in another season has its usual weather.
  const later = !!page.planned && page.planned.day !== day
  const target = page.planned?.day ?? page.picking ?? day
  const weather = weatherFor(dateOf(target), data.weather)
  const unknown = later && weather === data.weather
  const swapPool = replacements(data.items, look, item, unknown ? undefined : weather)
  const washing = stylingItems(data.items, item.id).filter(
    (p) => p.laundry && p.category === item.category && !look.ids.includes(p.id),
  )
  return (
    <Sheet title={'Swap ' + item.name} close={() => page.open('look')}>
      {swapPool.length > 2 && <T color={muted}>The best matches for this outfit come first.</T>}
      {swapPool.map((p) => (
        <Tap
          key={p.id}
          label={p.name}
          on={() => outfits.swapTo(p, look, item, day)}
          style={[row, { gap: 15 }]}
        >
          <View style={{ width: 60, height: 60, padding: 6, borderRadius: 12, backgroundColor: tile }}>
            <Photo item={p} />
          </View>
          <T f="m" style={{ flex: 1 }}>
            {p.name}
          </T>
          <ChevronRight size={18} color={ink} />
        </Tap>
      ))}
      {!swapPool.length && <T color={muted}>No other clean items in this category.</T>}
      {washing.length > 0 && (
        <Tap label="Review laundry" on={page.reviewLaundry} style={[row, { gap: 10, minHeight: 44 }]}>
          <WashingMachine size={18} color={accent} />
          <T style={{ flex: 1, lineHeight: 21 }}>
            {washing.length === 1 ? washing[0].name + ' is' : washing.length + ' more are'} in the
            laundry.
          </T>
          <T f="s" size={14} color={accent}>
            Review
          </T>
        </Tap>
      )}
      <Action label="Add item" on={page.add} secondary icon={Plus} />
    </Sheet>
  )
}

export function PlanSheet({
  data,
  look,
  day,
  page,
  outfits,
  style,
  refresh,
  go,
}: Props & Pick<Styling, 'style' | 'refresh'> & Pick<PageActions, 'go'>) {
  const { picking, close } = page
  return completeOutfit(partOf(data.items, look)) ? (
    <PlanOutfit
      data={data}
      look={look}
      today={day}
      target={picking}
      another={page.planned?.day}
      close={close}
      save={(d) => outfits.confirmPlan(d, look)}
    />
  ) : (
    <FinishLook
      data={data}
      look={look}
      close={close}
      basics={page.pickBasics}
      laundry={page.reviewLaundry}
      restyle={() => {
        go('Today', picking)
        refresh(data, style, look.ids[0], look.ids.slice(1))
      }}
    />
  )
}
