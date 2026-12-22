import React from 'react'
import { View } from 'react-native'
import { Clothes } from './Collection'
import { GuestImport } from './GuestImport'
import type { ItemActions } from './itemActions'
import type { Data, Piece } from './stylist'
import { T, Tap, center, ink, muted, paper, row, tile } from './ui'
import type { PageState } from './usePageState'
import { restingLabel } from './wardrobeFilters'
import { WardrobeStart } from './WardrobeStart'

type Props = {
  data: Data
  personal: Piece[]
  samples: Piece[]
  guest: boolean
  // Only an account can bring over a wardrobe that was started as a guest.
  member: boolean
  small: boolean
  page: PageState
  inspect: (item: Piece) => void
  showOutfits: () => void
  items: Pick<ItemActions, 'bringGuest' | 'changeLaundry'>
}

export function WardrobePage(props: Props) {
  const { data, personal, samples, guest, member, small, page, inspect, showOutfits, items } = props
  const { browseSamples, setBrowseSamples, open, add } = page
  const viewingSamples = !!samples.length && (browseSamples || !personal.length)
  const collection = viewingSamples ? samples : personal
  return (
    <View style={{ gap: 17 }}>
      {!personal.length && (
        <View style={{ gap: 14, marginBottom: 8 }}>
          <T f="h" heading size={small ? 31 : 43}>
            Build your wardrobe
          </T>
          {member && <GuestImport data={data} onAdd={items.bringGuest} />}
          <WardrobeStart
            wide
            list={() => open('list')}
            basics={page.pickBasics}
            guest={guest}
            photo={() => open('single')}
            scan={() => open('scan')}
            outfit={() => open('outfitScan')}
          />
        </View>
      )}
      {!!personal.length && !!samples.length && (
        <View
          style={[row, { backgroundColor: tile, padding: 4, borderRadius: 24, alignSelf: 'flex-start' }]}
        >
          {['My items', 'Samples'].map((name, i) => (
            <Tap
              key={name}
              on={() => setBrowseSamples(!!i)}
              selected={viewingSamples === !!i}
              label={name}
              style={[
                center,
                {
                  paddingHorizontal: 17,
                  minHeight: 36,
                  borderRadius: 22,
                  backgroundColor: viewingSamples === !!i ? ink : tile,
                },
              ]}
            >
              <T color={viewingSamples === !!i ? paper : muted} f="s" size={14}>
                {name}
              </T>
            </Tap>
          ))}
        </View>
      )}
      {!!collection.length && (
        <Clothes
          key={String(viewingSamples)}
          worn={viewingSamples ? undefined : data.worn}
          initialFilters={page.showResting && !viewingSamples ? { worn: restingLabel } : undefined}
          heading={!!personal.length}
          items={collection}
          sample={viewingSamples}
          onLaundry={items.changeLaundry}
          onOutfits={showOutfits}
          onItem={inspect}
          onAdd={add}
        />
      )}
    </View>
  )
}
