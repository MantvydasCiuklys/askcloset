import React, { useMemo, useState } from 'react'
import { View, type ViewStyle } from 'react-native'
import { Archive, Trash2 } from 'lucide-react-native'
import { Clothes } from './Collection'
import { GuestImport } from './GuestImport'
import type { ItemActions } from './itemActions'
import { PutAwaySheet } from './PutAway'
import { RemovePiecesSheet } from './RemovePieces'
import { forSeason } from './seasonalClothes'
import type { Data, Piece } from './stylist'
import { T, Tap, center, ink, muted, paper, row, tile } from './ui'
import type { PageState } from './usePageState'
import { restingLabel } from './wardrobeFilters'
import { WardrobeStart } from './WardrobeStart'

type Props = {
  data: Data
  today: string
  personal: Piece[]
  samples: Piece[]
  guest: boolean
  // Only an account can bring over a wardrobe that was started as a guest.
  member: boolean
  small: boolean
  page: PageState
  inspect: (item: Piece) => void
  showOutfits: () => void
  items: Pick<ItemActions, 'addPrices' | 'bringGuest' | 'changeLaundry' | 'putAway' | 'remove'>
}

const tool: ViewStyle = { ...row, minHeight: 44, gap: 7, paddingHorizontal: 12 }

export function WardrobePage(props: Props) {
  const { data, today, personal, samples, guest, member, small, page, inspect, showOutfits, items } =
    props
  const { browseSamples, setBrowseSamples, open, add } = page
  const [clearing, clear] = useState(false)
  const [storing, store] = useState(false)
  const viewingSamples = !!samples.length && (browseSamples || !personal.length)
  const unseasonal = useMemo(
    () => forSeason(personal, false, data, today).length,
    [personal, data, today],
  )
  const putAway = 'Put clothes away' + (unseasonal ? ' · ' + unseasonal + ' out of season' : '')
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
          overview={viewingSamples ? undefined : data}
          initialFilters={page.showResting && !viewingSamples ? { worn: restingLabel } : undefined}
          heading={!!personal.length}
          items={collection}
          sample={viewingSamples}
          onLaundry={items.changeLaundry}
          onPrices={items.addPrices}
          onOutfits={showOutfits}
          onItem={inspect}
          onAdd={add}
        />
      )}
      {!viewingSamples && personal.length > 3 && (
        <View style={[row, center, { flexWrap: 'wrap', columnGap: 10 }]}>
          <Tap label={putAway} on={() => store(true)} style={tool}>
            <Archive size={16} color={muted} />
            <T f="m" size={14} color={muted}>
              {putAway}
            </T>
          </Tap>
          <Tap label="Remove several pieces" on={() => clear(true)} style={tool}>
            <Trash2 size={16} color={muted} />
            <T f="m" size={14} color={muted}>
              Remove several pieces
            </T>
          </Tap>
        </View>
      )}
      {storing && (
        <PutAwaySheet
          items={personal}
          data={data}
          today={today}
          apply={items.putAway}
          close={() => store(false)}
        />
      )}
      {clearing && (
        <RemovePiecesSheet
          data={data}
          items={personal}
          remove={items.remove}
          close={() => clear(false)}
        />
      )}
    </View>
  )
}
