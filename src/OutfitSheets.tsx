import React from 'react'
import { View } from 'react-native'
import { ChevronRight, Plus } from 'lucide-react-native'
import { FinishLook } from './FinishLook'
import { LookDetails } from './LookDetails'
import { replacements } from './lookSwap'
import type { OutfitActions } from './outfitActions'
import { completeOutfit } from './outfitBase'
import type { PageActions } from './pageActions'
import { PlanOutfit } from './PlanOutfit'
import { partOf, type Data, type Look, type Piece } from './stylist'
import { Action, Photo, Sheet, T, Tap, ink, muted, row, tile } from './ui'
import type { PageState } from './usePageState'
import type { Styling } from './useStyling'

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
  return (
    <Sheet title={look.title} close={page.close} width={516}>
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
  // The forecast for another day is unknown.
  const later = !!page.planned && page.planned.day !== day
  const swapPool = replacements(data.items, look, item, later ? undefined : data.weather)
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
